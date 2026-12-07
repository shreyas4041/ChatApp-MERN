import { useEffect, useState } from "react";

const THRESHOLD = 14; // average frequency byte magnitude (0..255)
const HOLD_MS = 750;

/**
 * Monitors an object of { [participantId]: MediaStream | null } and returns
 * the id of the loudest currently speaking participant (with hold smoothing).
 */
export default function useActiveSpeaker(streamsById) {
  const [activeId, setActiveId] = useState(null);

  useEffect(() => {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return undefined;

    const entries = Object.entries(streamsById || {}).filter(
      ([, stream]) => stream && stream.getAudioTracks().some((t) => t.readyState === "live" && t.enabled),
    );
    if (entries.length === 0) {
      setActiveId(null);
      return undefined;
    }

    let ctx;
    const analyzers = [];
    try {
      ctx = new AudioCtx();
      entries.forEach(([id, stream]) => {
        try {
          const src = ctx.createMediaStreamSource(new MediaStream(stream.getAudioTracks()));
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 128;
          src.connect(analyser);
          analyzers.push({ id, analyser, data: new Uint8Array(analyser.frequencyBinCount) });
        } catch {
          /* ignore broken audio track */
        }
      });
    } catch {
      return undefined;
    }

    if (analyzers.length === 0) {
      ctx?.close().catch(() => {});
      return undefined;
    }

    let lastSpeaker = null;
    let lastSpokeAt = 0;

    const interval = setInterval(() => {
      let bestId = null;
      let bestLevel = THRESHOLD;

      for (const item of analyzers) {
        item.analyser.getByteFrequencyData(item.data);
        let sum = 0;
        for (let i = 0; i < item.data.length; i += 1) sum += item.data[i];
        const avg = sum / item.data.length;
        if (avg > bestLevel) {
          bestLevel = avg;
          bestId = item.id;
        }
      }

      const now = Date.now();
      if (bestId) {
        lastSpeaker = bestId;
        lastSpokeAt = now;
        setActiveId((prev) => (prev === bestId ? prev : bestId));
      } else if (lastSpeaker && now - lastSpokeAt > HOLD_MS) {
        lastSpeaker = null;
        setActiveId(null);
      }
    }, 180);

    return () => {
      clearInterval(interval);
      ctx?.close().catch(() => {});
    };
  }, [streamsById]);

  return activeId;
}
