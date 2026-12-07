import React, { useCallback, useEffect, useRef, useState } from "react";
import { Download, Eraser, Trash2, X } from "lucide-react";
import { drawStroke } from "../../utils/whiteboard";
import { IconButton, cn } from "../ui";

const COLORS = ["#111827", "#dc2626", "#2563eb", "#16a34a", "#f59e0b", "#9333ea"];
const SIZES = [3, 7, 14];
const ERASER = "#ffffff";
const MAX_POINTS = 120; // a long line is sent in pieces

const Whiteboard = ({ strokes, onStroke, onClear, onClose }) => {
  const boardRef = useRef(null);
  const canvasRef = useRef(null);
  const drawingRef = useRef(null);
  const [color, setColor] = useState(COLORS[0]);
  const [size, setSize] = useState(SIZES[0]);
  const [box, setBox] = useState({ width: 0, height: 0 });

  // A fixed 16:10 board, so drawings keep their shape on every screen.
  useEffect(() => {
    const element = boardRef.current;
    const fit = () => {
      const width = Math.min(element.clientWidth, (element.clientHeight * 16) / 10);
      setBox({ width: Math.floor(width), height: Math.floor((width * 10) / 16) });
    };
    fit();
    if (!window.ResizeObserver) return undefined;
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !box.width) return;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = box.width * ratio;
    canvas.height = box.height * ratio;
    const context = canvas.getContext("2d");
    context.scale(ratio, ratio);
    strokes.forEach((stroke) => drawStroke(context, stroke, box));
    if (drawingRef.current) drawStroke(context, drawingRef.current, box);
  }, [strokes, box]);

  useEffect(redraw, [redraw]);

  const pointOf = (event) => {
    const rect = canvasRef.current.getBoundingClientRect();
    const clamp = (n) => Math.min(1, Math.max(0, n));
    return [clamp((event.clientX - rect.left) / rect.width), clamp((event.clientY - rect.top) / rect.height)];
  };

  const start = (event) => {
    event.currentTarget.setPointerCapture?.(event.pointerId);
    drawingRef.current = { points: [pointOf(event)], color, width: size };
    redraw();
  };

  const move = (event) => {
    const stroke = drawingRef.current;
    if (!stroke) return;
    stroke.points.push(pointOf(event));
    if (stroke.points.length >= MAX_POINTS) {
      onStroke(stroke);
      drawingRef.current = { ...stroke, points: [stroke.points[stroke.points.length - 1]] };
      return;
    }
    const context = canvasRef.current.getContext("2d");
    drawStroke(context, { ...stroke, points: stroke.points.slice(-2) }, box);
  };

  const end = () => {
    const stroke = drawingRef.current;
    if (!stroke) return;
    drawingRef.current = null;
    onStroke(stroke);
  };

  const download = () => {
    const copy = document.createElement("canvas");
    copy.width = 1600;
    copy.height = 1000;
    const context = copy.getContext("2d");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, 1600, 1000);
    strokes.forEach((stroke) => drawStroke(context, stroke, copy));
    const link = document.createElement("a");
    link.href = copy.toDataURL("image/png");
    link.download = "whiteboard.png";
    link.click();
  };

  return (
    <section aria-label="Whiteboard" className="flex h-full min-h-0 flex-col rounded-3xl bg-surface p-2">
      <div className="flex flex-wrap items-center gap-1.5 pb-2">
        {COLORS.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={`Pen colour ${c}`}
            aria-pressed={color === c}
            onClick={() => setColor(c)}
            className={cn("h-7 w-7 rounded-full border border-line", color === c && "ring-2 ring-accent ring-offset-1")}
            style={{ background: c }}
          />
        ))}
        <IconButton
          size="sm"
          label="Eraser"
          aria-pressed={color === ERASER}
          className={color === ERASER ? "!bg-accent/15 !text-accent" : undefined}
          onClick={() => {
            setColor(ERASER);
            setSize(SIZES[2] * 2);
          }}
        >
          <Eraser size={17} />
        </IconButton>
        <span className="mx-1 h-5 w-px bg-line" />
        {SIZES.map((s) => (
          <button
            key={s}
            type="button"
            aria-label={`Pen size ${s}`}
            aria-pressed={size === s}
            onClick={() => setSize(s)}
            className={cn("grid h-7 w-7 place-items-center rounded-lg", size === s && "bg-elevated")}
          >
            <span className="rounded-full bg-ink" style={{ width: s, height: s }} />
          </button>
        ))}
        <span className="flex-1" />
        <IconButton size="sm" label="Download whiteboard" onClick={download}>
          <Download size={17} />
        </IconButton>
        <IconButton
          size="sm"
          label="Clear whiteboard"
          onClick={() => window.confirm("Clear the whiteboard for everyone?") && onClear()}
        >
          <Trash2 size={17} />
        </IconButton>
        <IconButton size="sm" label="Close whiteboard" onClick={onClose}>
          <X size={17} />
        </IconButton>
      </div>
      <div ref={boardRef} className="flex min-h-0 flex-1 items-center justify-center">
        <canvas
          ref={canvasRef}
          style={{ width: box.width, height: box.height, touchAction: "none" }}
          className="cursor-crosshair rounded-2xl border border-line bg-white"
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
        />
      </div>
    </section>
  );
};

export default Whiteboard;
