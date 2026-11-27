import type { ReactNode } from "react";
import { go } from "./net";

export function HowMenu() {
  return (
    <main className="phone guide">
      <p className="eyebrow">How to play</p>
      <h1>Two roles</h1>
      <div className="choice-stack">
        <button type="button" onClick={() => go("/how/operator")}>
          <strong>Operator</strong>
          <span>The TV. You run the table.</span>
        </button>
        <button type="button" onClick={() => go("/how/player")}>
          <strong>Player</strong>
          <span>A phone. You write and guess.</span>
        </button>
      </div>
      <button type="button" className="secondary" onClick={() => go("/")}>
        Back
      </button>
    </main>
  );
}

export function HowOperator() {
  return (
    <Guide
      title="Operator"
      lede="This screen stays on the TV. Phones do the writing and the guessing."
      other={{ href: "/how/player", label: "Player page" }}
      steps={[
        {
          title: "Open the table",
          body: (
            <>
              Tap <b>Host on this screen</b>. Leave this tab open. Phones join with the code or the QR.
            </>
          ),
        },
        {
          title: "Start",
          body: (
            <>
              <b>Warm-up</b> runs the trivia. <b>Write</b> skips to the memories. Both wait for 3 players. 10 is the limit.
            </>
          ),
        },
        {
          title: "Trivia",
          body: (
            <>
              <b>Reveal</b> shows the answer. <b>Next</b> moves on. <b>Write</b> can start at any question. The last warm-up question pays 2×.
            </>
          ),
        },
        {
          title: "Writing",
          body: (
            <>
              The count is how many memories are in. <b>Guess</b> opens the deck at 3. Waiting for more is fine.
            </>
          ),
        },
        {
          title: "Each memory",
          body: (
            <>
              <b>Reveal</b> names the author, the chapter, and the photo. They talk for 2 minutes, then the next one starts. <b>Next</b> or <b>Finale</b> moves on early. <b>End</b> leaves the rest as Still to tell. The last memory pays 2×.
            </>
          ),
        },
        {
          title: "Afterward",
          body: (
            <>
              <b>Download</b> saves the booklet. <b>Play again</b> keeps the players and clears the stories. Photos are deleted then, or 2 hours after the finale.
            </>
          ),
        },
      ]}
    />
  );
}

export function HowPlayer() {
  return (
    <Guide
      title="Player"
      lede="Join from your phone. The TV keeps score."
      other={{ href: "/how/operator", label: "Operator page" }}
      steps={[
        {
          title: "Get in",
          body: (
            <>
              Scan the QR, or tap <b>Join</b> and enter the code.
            </>
          ),
        },
        {
          title: "Sit down",
          body: (
            <>
              Add your name and age, then <b>Sit down</b>. Age stays private. It only opens the chapters you have lived.
            </>
          ),
        },
        {
          title: "Warm-up",
          body: (
            <>
              Pick an answer and <b>Lock</b>. It stays locked. A faster correct answer scores more. The last warm-up question pays 2×.
            </>
          ),
        },
        {
          title: "Chapters",
          body: (
            <>
              Open one. Write 30 to 240 characters, and leave the year out. <b>Upload a photo</b> if you want. <b>Done</b> brings you back. Skip any chapter. <b>I'm done writing</b> marks you ready, and still offers the ones you skipped.
            </>
          ),
        },
        {
          title: "Guess",
          body: (
            <>
              Pick the person and the chapter, then <b>Lock</b>. Sit out your own. A closer chapter and a faster lock score more. Your own memory scores 0.
            </>
          ),
        },
        {
          title: "Tell it",
          body: <>When your phone says You're up, you have 2 minutes.</>,
        },
        {
          title: "The end",
          body: (
            <>
              <b>Download</b> keeps the booklet on your phone.
            </>
          ),
        },
      ]}
    />
  );
}

function Guide({
  title,
  lede,
  steps,
  other,
}: {
  title: string;
  lede: string;
  steps: { title: string; body: ReactNode }[];
  other: { href: string; label: string };
}) {
  return (
    <main className="phone guide">
      <p className="eyebrow">How to play</p>
      <h1>{title}</h1>
      <p className="lede">{lede}</p>
      <ol className="steps">
        {steps.map((step) => (
          <li key={step.title}>
            <strong>{step.title}</strong>
            <p>{step.body}</p>
          </li>
        ))}
      </ol>
      <div className="actions">
        <button type="button" className="secondary" onClick={() => go("/how")}>
          Back
        </button>
        <button type="button" className="secondary" onClick={() => go(other.href)}>
          {other.label}
        </button>
      </div>
    </main>
  );
}
