/**
 * Single-owner microphone arbiter.
 *
 * The browser only reliably runs ONE SpeechRecognition session at a time.
 * The wake-word listener and the dictation recogniser were both grabbing the
 * mic, which made recognition randomly die with `aborted` / `audio-capture`.
 * Every mic consumer must go through here so hand-offs are serialised and the
 * previous owner is fully stopped (plus a short settle delay Chrome needs)
 * before the next one starts.
 */

type Owner = { name: string; stop: () => void | Promise<void> };

let current: Owner | null = null;
let chain: Promise<void> = Promise.resolve();

const HANDOFF_MS = 350;

const delay = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function micOwner(): string | null {
  return current?.name ?? null;
}

/** Takes the mic for `name`, stopping whoever holds it first. */
export async function acquireMic(name: string, stop: () => void | Promise<void>): Promise<void> {
  const run = async () => {
    if (current && current.name !== name) {
      try {
        await current.stop();
      } catch {
        /* ignore */
      }
      current = null;
      await delay(HANDOFF_MS);
    }
    current = { name, stop };
  };
  chain = chain.then(run, run);
  await chain;
}

export function releaseMic(name: string) {
  if (current?.name === name) current = null;
}
