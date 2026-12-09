/** Plays the boot chime. Browsers block audio until the first user gesture,
 * so if the AudioContext is suspended we retry on the next interaction. */
function chime(ctx: AudioContext) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(320, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.5);
  gain.gain.setValueAtTime(0.0001, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + 0.1);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.7);
  osc.connect(gain).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.75);
}

export async function playStartupChime(): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();

    const run = async () => {
      if (ctx.state === "suspended") {
        try {
          await ctx.resume();
        } catch {
          /* still blocked */
        }
      }
      if (ctx.state === "running") {
        chime(ctx);
        return true;
      }
      return false;
    };

    if (await run()) return;

    const onGesture = async () => {
      const ok = await run();
      if (ok) {
        window.removeEventListener("pointerdown", onGesture);
        window.removeEventListener("keydown", onGesture);
        window.removeEventListener("touchstart", onGesture);
      }
    };
    window.addEventListener("pointerdown", onGesture);
    window.addEventListener("keydown", onGesture);
    window.addEventListener("touchstart", onGesture);
  } catch {
    /* ignore */
  }
}
