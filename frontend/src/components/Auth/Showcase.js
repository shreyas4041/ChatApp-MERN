import React from "react";
import { Check, CheckCheck, Mic, Paperclip, Phone, Play, SendHorizontal, Video, X } from "lucide-react";
import { cn } from "../ui";

const WAVE = [8, 14, 20, 12, 18, 24, 16, 10, 22, 14, 8, 18, 12, 20, 10, 14, 8, 12];

const Face = ({ letter, className }) => (
  <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-[28%] text-sm font-bold text-white", className)}>
    {letter}
  </span>
);

// Decorative preview of the app for the signed-out pages.
const Showcase = ({ className }) => (
  <div className={cn("flex select-none flex-col gap-3", className)} aria-hidden="true">
    <div className="rounded-3xl bg-surface p-4 shadow-float">
      <div className="mb-4 flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-lg font-extrabold leading-tight text-ink">Design chat</p>
          <p className="text-xs text-muted">23 members, 10 online</p>
        </div>
        <span className="grid h-9 w-9 place-items-center rounded-full bg-elevated text-accent">
          <Phone size={16} />
        </span>
        <span className="grid h-9 w-9 place-items-center rounded-full bg-elevated text-accent">
          <Video size={16} />
        </span>
      </div>

      <div className="flex flex-col gap-2.5 text-[13px]">
        <div className="flex items-end gap-2">
          <Face letter="J" className="bg-orange" />
          <div className="max-w-[78%] rounded-2xl rounded-bl-md bg-elevated px-3.5 py-2">
            <p className="text-xs font-bold text-accent">Jasmin</p>
            <p className="text-ink">The new flows are ready. Take a look!</p>
          </div>
        </div>
        <div className="ml-auto max-w-[78%] rounded-2xl rounded-br-md bg-accent px-3.5 py-2 text-on-accent">
          <p>Love it. Shipping today 🚀</p>
          <p className="mt-0.5 flex items-center justify-end gap-1 text-[10px] opacity-75">
            09:41 <CheckCheck size={12} />
          </p>
        </div>
        <div className="flex items-end gap-2">
          <Face letter="A" className="bg-success" />
          <div className="flex items-center gap-2.5 rounded-2xl rounded-bl-md bg-elevated px-3 py-2">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-accent text-on-accent">
              <Play size={13} fill="currentColor" className="ml-0.5" />
            </span>
            <span className="flex h-6 items-center gap-[2px]">
              {WAVE.map((height, i) => (
                <span key={i} className={cn("w-[3px] rounded-full", i < 7 ? "bg-accent" : "bg-accent/35")} style={{ height }} />
              ))}
            </span>
            <span className="text-[10px] text-muted">0:24</span>
          </div>
        </div>
      </div>

      <div className="mt-4 flex items-center gap-3 rounded-2xl bg-elevated px-3 py-2.5 text-faint">
        <Paperclip size={17} />
        <span className="flex-1 text-[13px]">Your message</span>
        <Mic size={17} />
        <SendHorizontal size={17} className="text-accent" />
      </div>
    </div>

    <div className="ml-8 flex items-center gap-3 rounded-3xl bg-surface p-3.5 shadow-float">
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
    </div>
  </div>
);

export default Showcase;
