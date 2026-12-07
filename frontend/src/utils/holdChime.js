import { useEffect } from "react";

const playSoftChime = () => {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;

  let ctx;
  try {
    ctx = new AudioCtx();
    const now = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.03, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    gain.connect(ctx.destination);

    [440, 554.37].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.12);
      osc.connect(gain);
      osc.start(now + idx * 0.12);
      osc.stop(now + 0.46 + idx * 0.12);
    });

    setTimeout(() => ctx.close().catch(() => {}), 900);
  } catch {
    ctx?.close().catch(() => {});
  }
};

/**
 * Plays a gentle dual-tone chime periodically while a call is on hold.
 */
export function useHoldChime(enabled) {
  useEffect(() => {
    if (!enabled) return undefined;
    playSoftChime();
    const id = setInterval(playSoftChime, 6500);
    return () => clearInterval(id);
  }, [enabled]);
}
