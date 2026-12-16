import React, { useState } from "react";
import {
  Check,
  Copy,
  Hand,
  Mic,
  MicOff,
  SendHorizontal,
  Shield,
  UserX,
  X,
} from "lucide-react";
import { Avatar, Button, IconButton, Tabs, cn } from "../ui";

const nameOf = (user) =>
  [user?.firstName, user?.lastName].filter(Boolean).join(" ") || user?.username || "Guest";

const MeetingSidebar = ({
  panelTab,
  setPanelTab,
  onClose,
  count,
  room,
  meeting,
  tiles,
  code,
  onCopyInvite,
  t,
}) => {
  const [chatText, setChatText] = useState("");
  const [pollQuestion, setPollQuestion] = useState("");
  const [pollOptions, setPollOptions] = useState(["", ""]);

  const sendMeetingChat = (e) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    room.sendChat(chatText);
    setChatText("");
  };

  return (
    <div className="flex h-full flex-col bg-surface">
      <div className="safe-top flex items-center justify-between border-b border-line px-4 py-3">
        <Tabs
          value={panelTab}
          onChange={setPanelTab}
          tabs={[
            { value: "people", label: `People (${count})` },
            { value: "chat", label: t("room.chat"), count: room.chatMessages.length || undefined },
            { value: "polls", label: "Polls", count: room.polls.length || undefined },
          ]}
        />
        <IconButton size="sm" label={t("room.close")} onClick={onClose}>
          <X size={18} />
        </IconButton>
      </div>

      {panelTab === "people" ? (
        <>
          <div className="scroll-thin min-h-0 flex-1 overflow-y-auto p-3">
            {room.isHost && (
              <div className="mb-4 space-y-2 rounded-2xl border border-line bg-elevated/60 p-3">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-accent">
                  <Shield size={13} /> {t("room.hostControls")}
                </p>
                <label className="flex cursor-pointer items-center justify-between text-xs text-ink">
                  <span>{t("room.waitingRoom")}</span>
                  <input
                    type="checkbox"
                    checked={room.waitingRoomEnabled}
                    onChange={(e) => room.toggleWaitingRoom(e.target.checked)}
                    className="h-4 w-4 rounded border-line text-accent"
                  />
                </label>
                <Button size="sm" variant="soft" fullWidth onClick={room.muteAll}>
                  {t("room.muteAll")}
                </Button>
              </div>
            )}

            {room.isHost && room.waitingList.length > 0 && (
              <div className="mb-4 space-y-2 rounded-2xl border border-warn/40 bg-warn/10 p-3">
                <p className="text-xs font-semibold text-ink">
                  {t("room.waitingRoom")} ({room.waitingList.length})
                </p>
                {room.waitingList.map((w) => (
                  <div key={w.userId} className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-ink">{nameOf(w.user)}</span>
                    <div className="flex gap-1">
                      <IconButton size="sm" tone="accent" label={t("room.admit")} onClick={() => room.admitGuest(w.userId)}>
                        <Check size={14} />
                      </IconButton>
                      <IconButton size="sm" tone="danger" label={t("room.decline")} onClick={() => room.rejectGuest(w.userId)}>
                        <X size={14} />
                      </IconButton>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <ul>
              {tiles.map((tile) => (
                <li key={tile.id} className="flex items-center gap-2.5 rounded-2xl px-2 py-2">
                  <Avatar src={tile.user?.avatar} name={nameOf(tile.user)} size={36} />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">
                    {tile.isSelf ? `${nameOf(tile.user)} (${t("room.youLower")})` : nameOf(tile.user)}
                    {meeting.host?._id === tile.user?._id && <span className="ml-1.5 text-xs text-accent">{t("room.host")}</span>}
                  </span>
                  {tile.media.handRaised && <Hand size={15} className="text-warn" />}
                  {tile.media.muted ? <MicOff size={15} className="text-danger" /> : <Mic size={15} className="text-muted" />}
                  {room.isHost && !tile.isSelf && (
                    <>
                      <IconButton
                        size="sm"
                        label={t("room.muteParticipant")}
                        onClick={() => room.muteParticipant(tile.id)}
                      >
                        <MicOff size={14} />
                      </IconButton>
                      <IconButton
                        size="sm"
                        tone="danger"
                        label={t("room.removeParticipant")}
                        onClick={() => room.kickParticipant(tile.id)}
                      >
                        <UserX size={14} />
                      </IconButton>
                    </>
                  )}
                </li>
              ))}
            </ul>

            {(room.isHost || room.breakouts.length > 0) && (
              <div className="mt-4 space-y-2 rounded-2xl border border-line bg-elevated/50 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-accent">
                    Breakout rooms
                  </p>
                  {room.isHost && room.breakouts.length > 0 && (
                    <button
                      type="button"
                      onClick={room.closeBreakouts}
                      className="text-[11px] font-semibold text-danger hover:underline"
                    >
                      Close all
                    </button>
                  )}
                </div>
                {room.breakouts.length === 0 ? (
                  <div className="flex gap-2">
                    <Button size="sm" variant="soft" className="flex-1" onClick={() => room.createBreakouts(2)}>
                      2 rooms
                    </Button>
                    <Button size="sm" variant="soft" className="flex-1" onClick={() => room.createBreakouts(3)}>
                      3 rooms
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {room.breakouts.map((br) => {
                      const inHere = br.members.includes(room.self?._id);
                      return (
                        <div key={br.id} className="flex items-center justify-between rounded-xl bg-surface px-2.5 py-1.5 text-xs">
                          <span className="font-medium text-ink">
                            {br.name} <span className="text-muted">({br.members.length})</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => room.joinBreakout(inHere ? null : br.id)}
                            className={cn(
                              "rounded-lg px-2 py-0.5 text-[11px] font-semibold transition",
                              inHere ? "bg-accent text-on-accent" : "bg-elevated text-accent hover:bg-accent/15",
                            )}
                          >
                            {inHere ? "Leave" : "Join"}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
          <div className="safe-bottom border-t border-line p-4">
            <Button fullWidth variant="soft" startIcon={<Copy size={16} />} onClick={() => onCopyInvite(code, t)}>
              {t("room.copyInvite")}
            </Button>
          </div>
        </>
      ) : panelTab === "polls" ? (
        <div className="scroll-thin flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const opts = pollOptions.map((o) => o.trim()).filter(Boolean);
              if (!pollQuestion.trim() || opts.length < 2) return;
              room.createMeetingPoll(pollQuestion.trim(), opts);
              setPollQuestion("");
              setPollOptions(["", ""]);
            }}
            className="space-y-2 rounded-2xl border border-line bg-elevated/60 p-3"
          >
            <p className="text-xs font-semibold text-ink">Launch live poll</p>
            <input
              value={pollQuestion}
              onChange={(e) => setPollQuestion(e.target.value)}
              placeholder="Ask a question..."
              className="h-9 w-full rounded-xl bg-surface px-3 text-xs text-ink outline-none ring-1 ring-line focus:ring-accent"
            />
            {pollOptions.map((opt, idx) => (
              <input
                key={idx}
                value={opt}
                onChange={(e) =>
                  setPollOptions((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                }
                placeholder={`Option ${idx + 1}`}
                className="h-8 w-full rounded-xl bg-surface px-3 text-xs text-ink outline-none ring-1 ring-line focus:ring-accent"
              />
            ))}
            <div className="flex items-center justify-between gap-2 pt-1">
              {pollOptions.length < 4 && (
                <button
                  type="button"
                  onClick={() => setPollOptions((p) => [...p, ""])}
                  className="text-xs font-medium text-accent hover:underline"
                >
                  + Add option
                </button>
              )}
              <Button type="submit" size="sm" className="ml-auto">
                Create poll
              </Button>
            </div>
          </form>

          {room.polls.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted">No polls yet. Launch one above.</p>
          ) : (
            room.polls.map((poll) => {
              const totalVotes = poll.options.reduce((sum, o) => sum + o.votes.length, 0);
              return (
                <div key={poll.id} className="space-y-2 rounded-2xl border border-line bg-elevated/40 p-3">
                  <p className="text-xs font-semibold text-ink">{poll.question}</p>
                  <div className="space-y-1.5">
                    {poll.options.map((opt, idx) => {
                      const pct = totalVotes ? Math.round((opt.votes.length / totalVotes) * 100) : 0;
                      const voted = opt.votes.includes(room.self?._id);
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => room.voteMeetingPoll(poll.id, idx)}
                          className={cn(
                            "relative w-full overflow-hidden rounded-xl border px-3 py-1.5 text-left text-xs transition",
                            voted ? "border-accent bg-accent/10" : "border-line bg-surface hover:border-accent/60",
                          )}
                        >
                          <div
                            className="absolute inset-y-0 left-0 bg-accent/20 transition-all"
                            style={{ width: `${pct}%` }}
                          />
                          <div className="relative flex items-center justify-between gap-2">
                            <span className="truncate font-medium text-ink">{opt.text}</span>
                            <span className="shrink-0 text-[11px] text-muted">
                              {opt.votes.length} ({pct}%)
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[10px] text-muted">
                    By @{poll.createdBy} · {totalVotes} {totalVotes === 1 ? "vote" : "votes"}
                  </p>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <>
          <div className="scroll-thin min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3">
            {room.chatMessages.length === 0 ? (
              <p className="py-12 text-center text-xs text-muted">{t("room.noChat")}</p>
            ) : (
              room.chatMessages.map((msg) => (
                <div key={msg.id} className="rounded-2xl bg-elevated px-3 py-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-accent">@{msg.user?.username}</span>
                    <span className="text-[10px] text-muted">
                      {new Date(msg.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-ink">{msg.text}</p>
                </div>
              ))
            )}
          </div>
          <form onSubmit={sendMeetingChat} className="safe-bottom flex gap-2 border-t border-line p-3">
            <input
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              placeholder={t("room.chatPlaceholder")}
              className="h-10 min-w-0 flex-1 rounded-xl bg-elevated px-3 text-sm text-ink outline-none placeholder:text-faint"
            />
            <IconButton type="submit" tone="solid" label={t("room.send")} disabled={!chatText.trim()}>
              <SendHorizontal size={17} />
            </IconButton>
          </form>
        </>
      )}
    </div>
  );
};

export default MeetingSidebar;
