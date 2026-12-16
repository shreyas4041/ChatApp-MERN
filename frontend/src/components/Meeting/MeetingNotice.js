import React from "react";
import { Clock, Users } from "lucide-react";
import { BrandMark } from "../layout/BrandLogo";
import { Button, cn } from "../ui";

/** Full-screen notice for ended, kicked, disconnected, or errored meetings. */
const MeetingNotice = ({ title, text, tone, summary, backLabel, onBack }) => (
  <div className="app-viewport grid place-items-center bg-canvas p-6">
    <div className="w-full max-w-md rounded-3xl border border-line bg-surface p-8 text-center shadow-soft">
      <BrandMark size={44} className="mx-auto mb-5" />
      <h1 className="mb-2 text-xl font-bold text-ink">{title}</h1>
      <p className={cn("mb-5 text-sm", tone === "error" ? "text-danger" : "text-muted")}>{text}</p>
      {summary && (
        <div className="mb-6 rounded-2xl border border-line bg-elevated/60 p-4 text-left">
          <p className="text-xs font-semibold uppercase tracking-wider text-accent">Meeting summary</p>
          <p className="mt-1 text-sm font-semibold text-ink">{summary.title}</p>
          <div className="mt-2 flex items-center gap-4 text-xs text-muted">
            <span className="inline-flex items-center gap-1.5">
              <Clock size={13} className="text-accent" />
              {summary.durationMin} min
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Users size={13} className="text-accent" />
              {summary.attendeeCount} {summary.attendeeCount === 1 ? "participant" : "participants"}
            </span>
          </div>
        </div>
      )}
      <Button fullWidth onClick={onBack}>
        {backLabel}
      </Button>
    </div>
  </div>
);

export default MeetingNotice;
