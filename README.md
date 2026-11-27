# Thanks a Decade

A Thanksgiving table game. One computer is the TV. Everyone else joins from a phone, writes a memory from a chapter of their life, and the table guesses who wrote it and which chapter it came from.

**Play it:** [thanks-a-decade.iampaulos.workers.dev](https://thanks-a-decade.iampaulos.workers.dev)

How to play, on that same site:

- [Operator](https://thanks-a-decade.iampaulos.workers.dev/how/operator) — the TV
- [Player](https://thanks-a-decade.iampaulos.workers.dev/how/player) — a phone

The live game is a Cloudflare Worker. Each room is a Durable Object. Photos are stored in R2 and deleted when the host plays again, or about two hours after the finale.

## Local

```sh
npm install
npm run dev
```

Open the address Vite prints. Host on that computer. Phones on the same network join with the room code.

```sh
npm test
npm run test:e2e
```
