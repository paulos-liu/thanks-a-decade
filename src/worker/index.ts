import { DurableObject } from "cloudflare:workers";
import { isChapter, type LifeChapter, type MemorySlot } from "../game/decades";
import { apply, createRoom, normalize, type Action, type Room } from "../game/room";
import { viewFor } from "../game/view";

type Att = { role: "host" | "player" | "audience"; playerId?: string };

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ";
// The finale still shows the pictures. Delete them after the table has had time to look, even if nobody presses Play again.
const PHOTO_GRACE_MS = 2 * 60 * 60 * 1000;

export class TableRoom extends DurableObject<Env> {
  private room: Room | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      const stored = (await ctx.storage.get<Room>("room")) ?? null;
      this.room = stored ? normalize(stored) : null;
      if (!this.room || (await ctx.storage.getAlarm()) !== null) return;
      if (this.room.phase === "reveal" && this.room.talkEndsAt > 0) {
        await ctx.storage.setAlarm(Math.max(Date.now(), this.room.talkEndsAt));
        return;
      }
      if (this.room.phase === "finale" && this.room.entries.some((entry) => entry.hasPhoto)) {
        await ctx.storage.setAlarm(Date.now() + PHOTO_GRACE_MS);
      }
    });
  }

  async alarm(): Promise<void> {
    if (!this.room) return;
    if (this.room.phase === "reveal") {
      const result = apply(this.room, { type: "next" }, Date.now());
      if (result.ok) await this.persist(result.room);
      return;
    }
    if (this.room.phase !== "finale") return;
    await this.deleteRoomPhotos(this.room.code);
    if (!this.room.entries.some((entry) => entry.hasPhoto)) return;
    await this.persist({
      ...this.room,
      entries: this.room.entries.map((entry) => (entry.hasPhoto ? { ...entry, hasPhoto: false } : entry)),
    });
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.headers.get("Upgrade") === "websocket") return this.openSocket();
    if (request.method === "POST" && url.pathname === "/create") return this.create(url);
    if (request.method === "GET" && url.pathname === "/exists") {
      return this.room ? Response.json({ code: this.room.code }) : new Response("No table", { status: 404 });
    }
    const photo = url.pathname.match(/^\/photo\/([^/]+)$/);
    if (photo && (request.method === "PUT" || request.method === "POST")) return this.putPhoto(request, photo[1] ?? "");
    if (photo && request.method === "GET") return this.getPhoto(request, photo[1] ?? "");
    return new Response("Not found", { status: 404 });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message !== "string" || !this.room) {
      this.fail(ws, "This table does not exist.");
      return;
    }
    let data: Record<string, unknown>;
    try {
      data = JSON.parse(message) as Record<string, unknown>;
    } catch {
      this.fail(ws, "That message could not be read.");
      return;
    }
    const att = (ws.deserializeAttachment() as Att | null) ?? { role: "audience" };
    if (data.type === "hello") {
      await this.hello(ws, data, att);
      return;
    }
    if (data.type === "join") {
      await this.join(ws, data);
      return;
    }
    if (data.type === "host") {
      if (att.role !== "host") {
        this.fail(ws, "Only the host screen can do that.");
        return;
      }
      const action = hostAction(data.action);
      if (!action) {
        this.fail(ws, "That host control is not on this table.");
        return;
      }
      if (action.type === "next" && this.room.phase !== "reveal") {
        this.send(ws, { type: "state", view: viewFor(this.room, { role: "host" }, Date.now()) });
        return;
      }
      await this.commit(ws, apply(this.room, action, Date.now()), action.type === "again");
      return;
    }
    if (att.role !== "player" || !att.playerId) {
      this.fail(ws, "Join the table with your name.");
      return;
    }
    const action = playerAction(data, att.playerId);
    if (!action) {
      this.fail(ws, "That move is not part of this table.");
      return;
    }
    const before = this.room.entries.find((entry) => action.type === "remove" && entry.id === action.entryId);
    await this.commit(ws, apply(this.room, action, Date.now()));
    if (action.type === "clear_photo" || (action.type === "remove" && before?.hasPhoto)) {
      await this.env.PHOTOS.delete(this.photoKey(action.entryId));
    }
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    const att = ws.deserializeAttachment() as Att | null;
    if (!this.room || att?.role !== "player" || !att.playerId) return;
    const stillSeated = this.ctx.getWebSockets().some((other) => {
      if (other === ws) return false;
      const otherAtt = other.deserializeAttachment() as Att | null;
      return otherAtt?.role === "player" && otherAtt.playerId === att.playerId;
    });
    if (stillSeated) return;
    const result = apply(this.room, { type: "connect", playerId: att.playerId, connected: false }, Date.now());
    if (result.ok) await this.persist(result.room);
  }

  private openSocket(): Response {
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  private async create(url: URL): Promise<Response> {
    if (this.room) return new Response("taken", { status: 409 });
    const code = url.searchParams.get("code") ?? "";
    if (!/^[A-Z]{4}$/.test(code)) return new Response("Bad code", { status: 400 });
    const hostToken = crypto.randomUUID();
    const seedBytes = new Uint32Array(1);
    crypto.getRandomValues(seedBytes);
    this.room = createRoom({ code, hostToken, seed: seedBytes[0] || 1 });
    await this.ctx.storage.put("room", this.room);
    return Response.json({ code, hostToken });
  }

  private async hello(ws: WebSocket, data: Record<string, unknown>, att: Att): Promise<void> {
    if (!this.room) return;
    if (data.role === "host" && data.token === this.room.hostToken) {
      ws.serializeAttachment({ role: "host" } satisfies Att);
      this.send(ws, { type: "state", view: viewFor(this.room, { role: "host" }, Date.now()) });
      return;
    }
    if (data.role === "player" && typeof data.token === "string") {
      const player = this.room.players.find((item) => item.token === data.token);
      if (!player) {
        this.fail(ws, "Join the table with your name.");
        return;
      }
      ws.serializeAttachment({ role: "player", playerId: player.id } satisfies Att);
      const result = apply(this.room, { type: "connect", playerId: player.id, connected: true }, Date.now());
      if (result.ok) await this.persist(result.room);
      return;
    }
    ws.serializeAttachment({ role: "audience" } satisfies Att);
    this.send(ws, { type: "state", view: viewFor(this.room, { role: "audience" }, Date.now()) });
    void att;
  }

  private async join(ws: WebSocket, data: Record<string, unknown>): Promise<void> {
    if (!this.room) return;
    const name = typeof data.name === "string" ? data.name : "";
    const age = typeof data.age === "number" ? data.age : Number.NaN;
    const existing = typeof data.token === "string" ? this.room.players.find((player) => player.token === data.token) : undefined;
    const token = existing?.token ?? (typeof data.token === "string" ? data.token : crypto.randomUUID());
    const playerId = existing?.id ?? crypto.randomUUID();
    const result = apply(this.room, { type: "join", token, playerId, name, age }, Date.now());
    if (!result.ok) {
      this.fail(ws, result.error);
      return;
    }
    const joined = result.room.players.find((player) => player.token === token);
    ws.serializeAttachment({ role: "player", playerId: joined?.id ?? playerId } satisfies Att);
    await this.persist(result.room);
  }

  private async commit(ws: WebSocket, result: { ok: true; room: Room } | { ok: false; error: string }, wipePhotos = false): Promise<void> {
    if (!result.ok) {
      this.fail(ws, result.error);
      return;
    }
    if (wipePhotos && this.room) await this.deleteRoomPhotos(this.room.code);
    await this.persist(result.room);
  }

  private async persist(next: Room): Promise<void> {
    const previous = this.room;
    await this.ctx.storage.put("room", next);
    this.room = next;
    await this.syncAlarm(previous, next);
    this.broadcast();
  }

  private async syncAlarm(previous: Room | null, next: Room): Promise<void> {
    const enteredFinale = previous?.phase !== "finale" && next.phase === "finale";
    const leftFinale = previous?.phase === "finale" && next.phase !== "finale";
    if (enteredFinale) {
      if (next.entries.some((entry) => entry.hasPhoto)) await this.ctx.storage.setAlarm(Date.now() + PHOTO_GRACE_MS);
      else await this.ctx.storage.deleteAlarm();
      return;
    }
    if (leftFinale) {
      await this.ctx.storage.deleteAlarm();
      return;
    }
    if (next.phase === "reveal" && next.talkEndsAt > 0 && previous?.talkEndsAt !== next.talkEndsAt) {
      await this.ctx.storage.setAlarm(next.talkEndsAt);
      return;
    }
    if (previous?.phase === "reveal" && next.phase !== "reveal") await this.ctx.storage.deleteAlarm();
  }

  private async deleteRoomPhotos(code: string): Promise<void> {
    let cursor: string | undefined;
    do {
      const listed = await this.env.PHOTOS.list({ prefix: `${code}/`, cursor });
      await Promise.all(listed.objects.map((object) => this.env.PHOTOS.delete(object.key)));
      cursor = listed.truncated ? listed.cursor : undefined;
    } while (cursor);
  }

  private broadcast(): void {
    if (!this.room) return;
    const now = Date.now();
    for (const ws of this.ctx.getWebSockets()) {
      const att = (ws.deserializeAttachment() as Att | null) ?? { role: "audience" };
      const viewer =
        att.role === "host"
          ? ({ role: "host" } as const)
          : att.role === "player" && att.playerId
            ? ({ role: "player", playerId: att.playerId } as const)
            : ({ role: "audience" } as const);
      this.send(ws, { type: "state", view: viewFor(this.room, viewer, now) });
    }
  }

  private async putPhoto(request: Request, entryId: string): Promise<Response> {
    if (!this.room) return new Response("Missing table", { status: 404 });
    const token = request.headers.get("x-player-token") ?? "";
    const player = this.room.players.find((item) => item.token === token);
    const entry = this.room.entries.find((item) => item.id === entryId);
    if (!player || !entry || entry.playerId !== player.id) return Response.json({ error: "Save the memory before you add a photo." }, { status: 400 });
    if (this.room.phase !== "writing") return Response.json({ error: "Writing is closed." }, { status: 400 });
    const bytes = await request.arrayBuffer();
    if (bytes.byteLength === 0) return Response.json({ error: "That photo didn't come through. Try again." }, { status: 400 });
    await this.env.PHOTOS.put(this.photoKey(entryId), bytes, { httpMetadata: { contentType: "image/jpeg" } });
    const result = apply(this.room, { type: "attach_photo", playerId: player.id, entryId }, Date.now());
    if (!result.ok) return Response.json({ error: result.error }, { status: 400 });
    await this.persist(result.room);
    return Response.json({ ok: true });
  }

  private async getPhoto(request: Request, entryId: string): Promise<Response> {
    if (!this.room) return new Response("Missing table", { status: 404 });
    const entry = this.room.entries.find((item) => item.id === entryId);
    if (!entry?.hasPhoto) return new Response("No photo", { status: 404 });
    const open = this.room.phase === "finale" || this.room.revealedIds.includes(entryId);
    const token = request.headers.get("x-player-token") ?? "";
    const author = this.room.players.find((player) => player.id === entry.playerId);
    if (!open && token !== author?.token) return new Response("Not yet", { status: 404 });
    const object = await this.env.PHOTOS.get(this.photoKey(entryId));
    if (!object) return new Response("No photo", { status: 404 });
    return new Response(object.body, {
      headers: { "content-type": "image/jpeg", "cache-control": "private, no-store" },
    });
  }

  private photoKey(entryId: string): string {
    return `${this.room?.code ?? "room"}/${entryId}.jpg`;
  }

  private send(ws: WebSocket, message: unknown): void {
    try {
      ws.send(JSON.stringify(message));
    } catch {
      // The phone already left.
    }
  }

  private fail(ws: WebSocket, message: string): void {
    this.send(ws, { type: "error", message });
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/api/rooms" && request.method === "POST") return openTable(env);
    const room = url.pathname.match(/^\/api\/rooms\/([A-Z]{4})$/);
    if (room?.[1] && request.method === "GET") {
      return env.ROOM.getByName(room[1]).fetch(new Request("https://room/exists"));
    }
    const socket = url.pathname.match(/^\/api\/rooms\/([A-Z]{4})\/ws$/);
    if (socket?.[1] && request.headers.get("Upgrade") === "websocket") {
      return env.ROOM.getByName(socket[1]).fetch(request);
    }
    const upload = url.pathname.match(/^\/api\/rooms\/([A-Z]{4})\/entries\/([^/]+)\/photo$/);
    if (upload?.[1] && upload[2] && request.method === "POST") {
      return env.ROOM.getByName(upload[1]).fetch(new Request(`https://room/photo/${upload[2]}`, request));
    }
    const photo = url.pathname.match(/^\/api\/rooms\/([A-Z]{4})\/photos\/([^/]+)$/);
    if (photo?.[1] && photo[2] && request.method === "GET") {
      const headers = new Headers(request.headers);
      const token = url.searchParams.get("token");
      if (token) headers.set("x-player-token", token);
      return env.ROOM.getByName(photo[1]).fetch(new Request(`https://room/photo/${photo[2]}`, { headers }));
    }
    if (url.pathname.startsWith("/api/")) return Response.json({ error: "Not found" }, { status: 404 });
    return env.ASSETS.fetch(request);
  },
};

async function openTable(env: Env): Promise<Response> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const bytes = crypto.getRandomValues(new Uint8Array(4));
    const code = [...bytes].map((byte) => ALPHABET[byte % ALPHABET.length]).join("");
    const response = await env.ROOM.getByName(code).fetch(new Request(`https://room/create?code=${code}`, { method: "POST" }));
    if (response.ok) return response;
  }
  return Response.json({ error: "Could not open a table. Try again." }, { status: 500 });
}

function hostAction(action: unknown): Action | null {
  if (
    action === "start_trivia" ||
    action === "start_writing" ||
    action === "reveal_trivia" ||
    action === "next_trivia" ||
    action === "start_deck" ||
    action === "close_guess" ||
    action === "next" ||
    action === "end" ||
    action === "again"
  ) {
    return { type: action };
  }
  return null;
}

function playerAction(data: Record<string, unknown>, playerId: string): Action | null {
  if (data.type === "ready") return { type: "ready", playerId };
  if (data.type === "remove" && typeof data.entryId === "string") return { type: "remove", playerId, entryId: data.entryId };
  if (data.type === "clear_photo" && typeof data.entryId === "string") return { type: "clear_photo", playerId, entryId: data.entryId };
  if (data.type === "entry" && typeof data.entryId === "string" && typeof data.text === "string") {
    const slot = readSlot(data);
    if (!slot) return null;
    return { type: "entry", playerId, entryId: data.entryId, text: data.text, ...slot };
  }
  if (data.type === "trivia_lock" && typeof data.choice === "number" && typeof data.questionId === "string") {
    return { type: "trivia_lock", playerId, choice: data.choice, questionId: data.questionId };
  }
  if (data.type === "lock" && typeof data.personId === "string" && typeof data.entryId === "string") {
    const slot = readSlot(data);
    if (!slot) return null;
    return { type: "lock", playerId, personId: data.personId, entryId: data.entryId, ...slot };
  }
  return null;
}

function readSlot(data: Record<string, unknown>): MemorySlot | null {
  if (data.kind === "calendar" && typeof data.decade === "number") return { kind: "calendar", decade: data.decade };
  if (data.kind === "life" && isChapter(data.chapter)) return { kind: "life", chapter: data.chapter as LifeChapter };
  return null;
}
