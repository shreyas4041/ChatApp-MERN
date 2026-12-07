import api from "../api";

/**
 * Mixes local + remote MediaStreams into a WebM recording and uploads it to the
 * user's Vynora Recordings Vault (plus optional local download).
 */
export function createCallRecorder({ streams = [], videoTrack = null } = {}) {
  if (!window.MediaRecorder) {
    throw new Error("Recording is not supported in this browser.");
  }

  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const audioCtx = AudioCtx ? new AudioCtx() : null;
  const dest = audioCtx ? audioCtx.createMediaStreamDestination() : null;

  const sources = [];
  if (audioCtx && dest) {
    streams.forEach((stream) => {
      if (!stream || !stream.getAudioTracks().length) return;
      try {
        const src = audioCtx.createMediaStreamSource(new MediaStream(stream.getAudioTracks()));
        src.connect(dest);
        sources.push(src);
      } catch {
        /* ignore disconnected track */
      }
    });
  }

  const combinedTracks = [
    ...(dest?.stream.getAudioTracks() || []),
    ...(videoTrack ? [videoTrack] : []),
  ];
  if (!combinedTracks.length) {
    audioCtx?.close().catch(() => { });
    throw new Error("No active audio or video tracks to record.");
  }

  const combinedStream = new MediaStream(combinedTracks);
  const mimeCandidates = videoTrack
    ? ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"]
    : ["audio/webm;codecs=opus", "audio/webm"];
  const mimeType = mimeCandidates.find((t) => MediaRecorder.isTypeSupported(t));
  const recorder = new MediaRecorder(combinedStream, mimeType ? { mimeType } : undefined);
  const chunks = [];
  const startedAt = Date.now();

  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const stopAndDownload = ({ autoDownload = true } = {}) =>
    new Promise((resolve) => {
      recorder.onstop = () => {
        sources.forEach((s) => s.disconnect());
        audioCtx?.close().catch(() => { });
        const resolvedMime = recorder.mimeType || (videoTrack ? "video/webm" : "audio/webm");
        const blob = new Blob(chunks, { type: resolvedMime });
        const duration = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
        if (autoDownload && blob.size > 0) {
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `vynora-recording-${new Date().toISOString().replace(/[:.]/g, "-")}.webm`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 5000);
        }
        resolve({ blob, mimeType: resolvedMime, duration });
      };
      if (recorder.state !== "inactive") recorder.stop();
      else resolve({ blob: null, mimeType: "video/webm", duration: 0 });
    });

  recorder.start(1000);
  return { stopAndDownload };
}

export async function uploadRecordingToVault({ blob, title, sourceType = "call", duration = 0, participants = [] }) {
  if (!blob || blob.size === 0) return null;
  const formData = new FormData();
  const ext = blob.type.includes("mp4") ? "mp4" : "webm";
  formData.append("recording", new File([blob], `recording-${Date.now()}.${ext}`, { type: blob.type || "video/webm" }));
  formData.append("title", title || "Vynora recording");
  formData.append("sourceType", sourceType);
  formData.append("duration", String(duration));
  formData.append("participants", JSON.stringify(participants));
  const { data } = await api.post("/recordings", formData);
  return data;
}
