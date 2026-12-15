import React from "react";
import { motion } from "framer-motion";
import { Check, CheckCheck, Flame, Mic, Paperclip, Phone, Play, Rocket, SendHorizontal, Video, X } from "lucide-react";
import { cn } from "../ui";

const WAVE = [8, 14, 20, 12, 18, 24, 16, 10, 22, 14, 8, 18, 12, 20, 10, 14, 8, 12];

const Face = ({ letter, className }) => (
  <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-[28%] text-xs font-bold text-white", className)}>
    {letter}
  </span>
);

const bubbleIn = (delay) => ({
  initial: { opacity: 0, y: 10, scale: 0.97 },
  animate: { opacity: 1, y: 0, scale: 1 },
  transition: { duration: 0.35, delay, ease: [0.22, 1, 0.36, 1] },
});

// Animated preview of the chat & friend-request experience for signed-out pages.
const Showcase = ({ className }) => (
  <div className={cn("flex select-none flex-col gap-3", className)} aria-hidden="true">
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className="rounded-3xl border border-line/80 bg-surface/95 p-4 shadow-float backdrop-blur-md"
    >
      <div className="mb-3.5 flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-base font-extrabold leading-tight text-ink">Design chat</p>
          <p className="text-xs text-muted">23 members, 10 online</p>
        </div>
        <span className="grid h-8 w-8 place-items-center rounded-full bg-elevated text-accent">
          <Phone size={15} />
        </span>
        <motion.span
          animate={{ scale: [1, 1.08, 1] }}
          transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut" }}
          className="grid h-8 w-8 place-items-center rounded-full bg-elevated text-accent ring-1 ring-accent/25"
        >
          <Video size={15} />
        </motion.span>
      </div>

      <div className="flex flex-col gap-2 text-[13px]">
        <motion.div {...bubbleIn(0.15)} className="flex items-end gap-2">
          <Face letter="J" className="bg-orange" />
          <div className="max-w-[78%] rounded-2xl rounded-bl-md bg-elevated px-3 py-1.5">
            <p className="text-[11px] font-bold text-accent">Jasmin</p>
            <p className="leading-snug text-ink">The new flows are ready. Take a look!</p>
          </div>
        </motion.div>

        <motion.div
          {...bubbleIn(0.35)}
          className="ml-auto max-w-[78%] rounded-2xl rounded-br-md bg-accent/15 px-3 py-1.5 text-ink ring-1 ring-accent/25"
        >
          <p className="flex items-center gap-1.5 leading-snug">
            Love it. Shipping today <Rocket size={13} className="shrink-0 text-accent" />
          </p>
          <div className="mt-0.5 flex items-center justify-between gap-2">
            <motion.span
              initial={{ scale: 0.7, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.85, type: "spring", stiffness: 450, damping: 20 }}
              className="inline-flex items-center gap-1 rounded-full bg-surface/80 px-1.5 py-0.5 text-[10px] font-semibold"
            >
              <Flame size={11} className="text-amber-400" /> 3
            </motion.span>
            <p className="flex items-center gap-1 text-[10px] text-muted">
              09:41 <CheckCheck size={12} className="text-accent" />
            </p>
          </div>
        </motion.div>

        <motion.div {...bubbleIn(0.55)} className="flex items-end gap-2">
          <Face letter="A" className="bg-success" />
          <div className="flex items-center gap-2.5 rounded-2xl rounded-bl-md bg-elevated px-3 py-1.5">
            <span className="grid h-7 w-7 place-items-center rounded-full bg-accent text-on-accent">
              <Play size={12} fill="currentColor" className="ml-0.5" />
            </span>
            <span className="flex h-5 items-center gap-[2px]">
              {WAVE.map((height, i) => (
                <motion.span
                  key={i}
                  animate={{ scaleY: [0.7, 1.15, 0.75] }}
                  transition={{
                    duration: 1.4,
                    delay: i * 0.08,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }}
                  className={cn("w-[2.5px] origin-center rounded-full", i < 8 ? "bg-accent" : "bg-accent/40")}
                  style={{ height }}
                />
              ))}
            </span>
            <span className="text-[10px] text-muted">0:24</span>
          </div>
        </motion.div>

        <motion.div {...bubbleIn(0.75)} className="flex items-center gap-1.5 pl-10 text-[11px] text-muted">
          <span>Maya is typing</span>
          <span className="inline-flex gap-0.5">
            {[0, 1, 2].map((dot) => (
              <motion.span
                key={dot}
                animate={{ y: [0, -3, 0], opacity: [0.4, 1, 0.4] }}
                transition={{ duration: 0.9, delay: dot * 0.16, repeat: Infinity }}
                className="h-1 w-1 rounded-full bg-accent"
              />
            ))}
          </span>
        </motion.div>
      </div>

      <div className="mt-3 flex items-center gap-2.5 rounded-2xl bg-elevated px-3 py-2 text-faint">
        <Paperclip size={16} />
        <span className="flex-1 text-xs">Your message</span>
        <Mic size={16} />
        <SendHorizontal size={16} className="text-accent" />
      </div>
    </motion.div>

    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: [0, -5, 0] }}
      transition={{
        opacity: { duration: 0.4, delay: 0.5 },
        y: { duration: 4.5, delay: 0.9, repeat: Infinity, ease: "easeInOut" },
      }}
      className="ml-8 flex items-center gap-3 rounded-3xl border border-line/80 bg-surface/95 p-3 shadow-float backdrop-blur-md"
    >
      <Face letter="O" className="bg-accent" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold text-ink">Osman</p>
        <p className="truncate text-xs text-muted">wants to be your friend</p>
      </div>
      <span className="grid h-8 w-8 place-items-center rounded-full bg-accent text-on-accent">
        <Check size={15} />
      </span>
      <span className="grid h-8 w-8 place-items-center rounded-full bg-elevated text-muted">
        <X size={15} />
      </span>
    </motion.div>
  </div>
);

export default Showcase;
