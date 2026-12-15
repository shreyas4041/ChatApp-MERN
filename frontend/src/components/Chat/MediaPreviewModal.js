import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Download, RotateCcw, X, ZoomIn, ZoomOut } from "lucide-react";
import { Button, Modal } from "../ui";
import { FADE_IN, POP_IN, TRANSITION_FAST } from "../../utils/motion";

const ZOOM_STEPS = [1, 1.5, 2];

const MediaPreviewModal = ({ open, onClose, fileUrl, fileName, fileType, mimeType }) => {
  const [zoomIdx, setZoomIdx] = useState(0);
  const isLightbox = fileType === "image" || fileType === "gif" || fileType === "video";
  const isZoomable = fileType === "image" || fileType === "gif";
  const zoom = ZOOM_STEPS[zoomIdx] || 1;

  useEffect(() => {
    setZoomIdx(0);
  }, [open, fileUrl]);

  useEffect(() => {
    if (!open || !isLightbox) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
      if (isZoomable && (e.key === "+" || e.key === "=")) {
        setZoomIdx((i) => Math.min(ZOOM_STEPS.length - 1, i + 1));
      }
      if (isZoomable && e.key === "-") {
        setZoomIdx((i) => Math.max(0, i - 1));
      }
      if (isZoomable && e.key === "0") {
        setZoomIdx(0);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, isLightbox, isZoomable, onClose]);

  if (isLightbox) {
    return (
      <AnimatePresence>
        {open && (
          <motion.div
            key="media-lightbox"
            initial={FADE_IN.initial}
            animate={FADE_IN.animate}
            exit={FADE_IN.exit}
            transition={FADE_IN.transition}
            role="dialog"
            aria-modal="true"
            aria-label={fileName || "Media preview"}
            className="fixed inset-0 z-50 flex flex-col bg-black/90 backdrop-blur-md"
          >
            {/* Top floating toolbar */}
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-black/40 px-4 py-3 text-white">
              <p className="min-w-0 truncate text-sm font-medium text-white/90">
                {fileName || "Preview"}
              </p>
              <div className="flex shrink-0 items-center gap-1.5">
                {isZoomable && (
                  <>
                    <button
                      type="button"
                      onClick={() => setZoomIdx((i) => Math.max(0, i - 1))}
                      disabled={zoomIdx === 0}
                      aria-label="Zoom out"
                      className="rounded-lg bg-white/10 p-2 text-white/90 transition hover:bg-white/20 disabled:opacity-35"
                    >
                      <ZoomOut size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setZoomIdx(0)}
                      aria-label="Reset zoom"
                      className="min-w-[3.25rem] rounded-lg bg-white/10 px-2 py-1.5 text-xs font-medium text-white/90 transition hover:bg-white/20"
                    >
                      {Math.round(zoom * 100)}%
                    </button>
                    <button
                      type="button"
                      onClick={() => setZoomIdx((i) => Math.min(ZOOM_STEPS.length - 1, i + 1))}
                      disabled={zoomIdx === ZOOM_STEPS.length - 1}
                      aria-label="Zoom in"
                      className="rounded-lg bg-white/10 p-2 text-white/90 transition hover:bg-white/20 disabled:opacity-35"
                    >
                      <ZoomIn size={16} />
                    </button>
                    {zoom > 1 && (
                      <button
                        type="button"
                        onClick={() => setZoomIdx(0)}
                        aria-label="Reset view"
                        className="rounded-lg bg-white/10 p-2 text-white/90 transition hover:bg-white/20"
                      >
                        <RotateCcw size={16} />
                      </button>
                    )}
                  </>
                )}
                <a
                  href={fileUrl}
                  download={fileName || true}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Download"
                  className="rounded-lg bg-white/10 p-2 text-white/90 transition hover:bg-white/20"
                >
                  <Download size={16} />
                </a>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close preview"
                  className="rounded-lg bg-white/10 p-2 text-white/90 transition hover:bg-white/20"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Stage */}
            <div
              onClick={(e) => {
                if (e.target === e.currentTarget) onClose?.();
              }}
              className="flex flex-1 items-center justify-center overflow-auto p-4 sm:p-8"
            >
              <motion.div
                initial={POP_IN.initial}
                animate={POP_IN.animate}
                exit={POP_IN.exit}
                transition={TRANSITION_FAST}
                className="flex items-center justify-center"
              >
                {fileType === "video" ? (
                  <video
                    src={fileUrl}
                    controls
                    autoPlay
                    className="max-h-[84dvh] max-w-[92vw] rounded-xl shadow-2xl"
                  />
                ) : (
                  <img
                    src={fileUrl}
                    alt={fileName || "Media"}
                    onClick={() => setZoomIdx((i) => (i === 0 ? 1 : 0))}
                    style={{ transform: `scale(${zoom})` }}
                    className={`max-h-[84dvh] max-w-[92vw] rounded-xl object-contain shadow-2xl transition-transform duration-200 ${zoom > 1 ? "cursor-zoom-out" : "cursor-zoom-in"
                      }`}
                  />
                )}
              </motion.div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    );
  }

  const renderNonLightboxMedia = () => {
    if (fileType === "audio") {
      return <audio src={fileUrl} controls className="w-full" />;
    }
    if (mimeType === "application/pdf") {
      return (
        <iframe
          src={fileUrl}
          title={fileName || "PDF preview"}
          className="h-[70dvh] w-full rounded-xl border border-line"
        />
      );
    }
    return (
      <p className="py-8 text-center text-muted">
        Preview not available for this file type. Use Download to open it.
      </p>
    );
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={fileName || "Preview"}
      size={mimeType === "application/pdf" ? "xl" : "md"}
      footer={
        <>
          <Button
            as="a"
            href={fileUrl}
            download={fileName || true}
            target="_blank"
            rel="noopener noreferrer"
            variant="soft"
            startIcon={<Download size={16} />}
          >
            Download
          </Button>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </>
      }
    >
      {renderNonLightboxMedia()}
    </Modal>
  );
};

export default MediaPreviewModal;
