export const BACKGROUND_PRESETS = [
  { id: "blur", label: "Blur", colors: null },
  { id: "studio", label: "Studio", colors: ["#1e293b", "#0f172a"] },
  { id: "emerald", label: "Emerald", colors: ["#064e3b", "#09090b"] },
  { id: "ocean", label: "Ocean", colors: ["#0c4a6e", "#1e1b4b"] },
  { id: "warm", label: "Warm", colors: ["#451a03", "#1c1917"] },
];

/**
 * Real-time portrait background blur & virtual background processor using Canvas2D.
 * Takes a raw camera MediaStreamTrack and produces a new MediaStreamTrack
 * where the outer surroundings are blurred or replaced with a studio gradient
 * while keeping the center portrait sharp.
 */
export function createBlurredVideoTrack(rawVideoTrack, mode = "blur", customImageUrl = null) {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.srcObject = new MediaStream([rawVideoTrack]);

  const settings = rawVideoTrack.getSettings?.() || {};
  const width = settings.width || 640;
  const height = settings.height || 480;

  const outCanvas = document.createElement("canvas");
  outCanvas.width = width;
  outCanvas.height = height;
  const outCtx = outCanvas.getContext("2d");

  const maskCanvas = document.createElement("canvas");
  maskCanvas.width = width;
  maskCanvas.height = height;
  const maskCtx = maskCanvas.getContext("2d");

  const preset = BACKGROUND_PRESETS.find((p) => p.id === mode);
  let customImg = null;
  if (mode === "custom" && customImageUrl) {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      customImg = img;
    };
    img.src = customImageUrl;
  }
  let stopped = false;
  let rafId = null;

  const drawFrame = () => {
    if (stopped) return;
    if (video.readyState >= 2) {
      // 1. Draw custom image, blurred video, or virtual gradient background
      outCtx.save();
      if (mode === "custom" && customImg) {
        const scale = Math.max(width / customImg.width, height / customImg.height);
        const dw = customImg.width * scale;
        const dh = customImg.height * scale;
        outCtx.drawImage(customImg, (width - dw) / 2, (height - dh) / 2, dw, dh);
      } else if (preset?.colors) {
        const bgGrad = outCtx.createLinearGradient(0, 0, width, height);
        bgGrad.addColorStop(0, preset.colors[0]);
        bgGrad.addColorStop(1, preset.colors[1]);
        outCtx.fillStyle = bgGrad;
        outCtx.fillRect(0, 0, width, height);
      } else {
        outCtx.filter = "blur(14px)";
        outCtx.drawImage(video, 0, 0, width, height);
      }
      outCtx.restore();

      // 2. Prepare sharp portrait cutout using a soft feathered elliptical mask
      maskCtx.clearRect(0, 0, width, height);
      maskCtx.save();
      const cx = width * 0.5;
      const cy = height * 0.52;
      const rx = width * 0.28;
      const ry = height * 0.42;
      const grad = maskCtx.createRadialGradient(cx, cy, Math.min(rx, ry) * 0.55, cx, cy, Math.max(rx, ry) * 1.15);
      grad.addColorStop(0, "rgba(0,0,0,1)");
      grad.addColorStop(0.7, "rgba(0,0,0,0.92)");
      grad.addColorStop(1, "rgba(0,0,0,0)");

      maskCtx.fillStyle = grad;
      maskCtx.beginPath();
      maskCtx.ellipse(cx, cy, rx * 1.25, ry * 1.2, 0, 0, Math.PI * 2);
      maskCtx.fill();
      maskCtx.globalCompositeOperation = "source-in";
      maskCtx.drawImage(video, 0, 0, width, height);
      maskCtx.restore();

      // 3. Composite sharp portrait over background
      outCtx.drawImage(maskCanvas, 0, 0, width, height);
    }
    rafId = requestAnimationFrame(drawFrame);
  };

  video.play().then(drawFrame).catch(drawFrame);

  const stream = outCanvas.captureStream(24);
  const track = stream.getVideoTracks()[0];

  const stop = () => {
    stopped = true;
    if (rafId) cancelAnimationFrame(rafId);
    track?.stop();
    video.srcObject = null;
  };

  return { track, stop };
}
