/**
 * Real-time portrait background blur processor using Canvas2D.
 * Takes a raw camera MediaStreamTrack and produces a new MediaStreamTrack
 * where the outer surroundings are blurred while keeping the center portrait sharp.
 */
export function createBlurredVideoTrack(rawVideoTrack) {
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

  let stopped = false;
  let rafId = null;

  const drawFrame = () => {
    if (stopped) return;
    if (video.readyState >= 2) {
      // 1. Draw blurred full background
      outCtx.save();
      outCtx.filter = "blur(14px)";
      outCtx.drawImage(video, 0, 0, width, height);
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

      // 3. Composite sharp portrait over blurred background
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
