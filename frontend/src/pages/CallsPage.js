import React, { useEffect, useMemo } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useSearchParams } from "react-router-dom";
import { toast } from "react-toastify";
import {
  Phone,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  Trash2,
  Video,
} from "lucide-react";
import {
  clearCallHistory,
  deleteCallLog,
  fetchCallHistory,
  markCallsSeen,
} from "../redux/actions/callHistoryActions";
import { initiateCallAction } from "../redux/actions/callActions";
import { Avatar, Button, EmptyState, IconButton, Spinner, Tabs, cn, PageCard, PageBody, PageHeader } from "../components/ui";
import RecordingsTab from "../components/Call/RecordingsTab";

const MISSED = ["missed", "cancelled", "busy"];

const formatDuration = (seconds) => {
  if (!seconds) return "";
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (m >= 60) return `${Math.floor(m / 60)}h ${m % 60}m`;
  return m ? `${m}m ${s}s` : `${s}s`;
};

const dayLabel = (iso) => {
  const date = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return "Today";
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return date.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" });
};

// What to show in the subtitle, e.g. "Missed video call" / "Outgoing · 3m 12s".
const describe = (call) => {
  const kind = call.callType === "video" ? "video" : "voice";
  if (MISSED.includes(call.status) && call.direction === "incoming") return `Missed ${kind} call`;
  if (call.status === "rejected") return call.direction === "outgoing" ? `${kind} call declined` : `Declined ${kind} call`;
  if (call.direction === "outgoing" && ["missed", "cancelled", "busy"].includes(call.status)) {
    return call.status === "busy" ? "Busy" : call.status === "cancelled" ? `Cancelled ${kind} call` : "No answer";
  }
  const base = call.direction === "outgoing" ? "Outgoing" : "Incoming";
  const length = formatDuration(call.duration);
  return `${base} ${kind} call${length ? ` · ${length}` : ""}`;
};

const DirectionIcon = ({ call }) => {
  const missed = MISSED.includes(call.status) && call.direction === "incoming";
  if (missed) return <PhoneMissed size={14} className="text-danger" />;
  if (call.direction === "outgoing") return <PhoneOutgoing size={14} className="text-muted" />;
  return <PhoneIncoming size={14} className="text-success" />;
};

const CallsPage = () => {
  const dispatch = useDispatch();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get("tab") === "recordings" ? "recordings" : null;
  const currentUser = useSelector((state) => state.auth.user);
  const { calls, filter, loading, loadingMore, hasMore, error } = useSelector((state) => state.callHistory);

  const unseenMissed = useSelector((state) => state.callHistory.unseenMissed);

  useEffect(() => {
    const driveState = searchParams.get("drive");
    const driveError = searchParams.get("drive_error");
    if (driveState === "connected") {
      toast.success("Google Drive connected for your recordings!");
      searchParams.delete("drive");
      setSearchParams(searchParams, { replace: true });
    } else if (driveError) {
      toast.error(`Google Drive error: ${driveError}`);
      searchParams.delete("drive_error");
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    dispatch(fetchCallHistory("all"));
  }, [dispatch]);

  // Looking at this page clears the missed-call badge.
  useEffect(() => {
    dispatch(markCallsSeen());
  }, [dispatch, unseenMissed > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  // Group rows by day, newest first.
  const groups = useMemo(() => {
    const result = [];
    calls.forEach((call) => {
      const label = dayLabel(call.startedAt);
      const last = result[result.length - 1];
      if (last && last.label === label) last.calls.push(call);
      else result.push({ label, calls: [call] });
    });
    return result;
  }, [calls]);

  const callBack = (call, type) => {
    if (!call.peer?._id) return;
    dispatch(initiateCallAction(call.peer, currentUser, type));
  };

  const loadMore = () => {
    const last = calls[calls.length - 1];
    if (last) dispatch(fetchCallHistory(filter, last.startedAt));
  };

  return (
    <PageCard>
      <PageBody>
        <PageHeader
          title="Calls"
          subtitle="Your voice and video call history and saved recordings."
          actions={
            !activeTab &&
            calls.length > 0 && (
              <Button
                size="sm"
                variant="danger-soft"
                startIcon={<Trash2 size={15} />}
                onClick={() => window.confirm("Clear your whole call history?") && dispatch(clearCallHistory())}
              >
                Clear all
              </Button>
            )
          }
        />

        <Tabs
          value={activeTab || filter}
          onChange={(value) => {
            if (value === "recordings") {
              setSearchParams({ tab: "recordings" }, { replace: true });
            } else {
              if (activeTab) setSearchParams({}, { replace: true });
              dispatch(fetchCallHistory(value));
            }
          }}
          tabs={[
            { value: "all", label: "All calls" },
            { value: "missed", label: "Missed" },
            { value: "recordings", label: "Recordings" },
          ]}
        />

        {activeTab === "recordings" ? (
          <RecordingsTab />
        ) : (
          <div>
            <div className="min-h-[300px] pt-3">
              {error && <p className="p-3 text-sm text-danger">{error}</p>}

              {loading && calls.length === 0 ? (
                <div className="grid place-items-center py-14 text-accent">
                  <Spinner size={26} />
                </div>
              ) : calls.length === 0 ? (
                <EmptyState icon={<Phone size={24} />} title={filter === "missed" ? "No missed calls" : "No calls yet"}>
                  {filter === "missed"
                    ? "Calls you didn't pick up will show here."
                    : "Voice and video calls with your friends will appear here."}
                </EmptyState>
              ) : (
                groups.map((group) => (
                  <section key={group.label} className="mb-2">
                    <h2 className="px-3 pb-1 pt-3 text-xs font-semibold uppercase tracking-wide text-faint">{group.label}</h2>
                    <ul className="grid grid-cols-1 gap-2 lg:grid-cols-2 xl:grid-cols-3">
                      {group.calls.map((call) => {
                        const missed = MISSED.includes(call.status) && call.direction === "incoming";
                        return (
                          <li
                            key={call._id}
                            className="group flex min-w-0 items-center gap-3 rounded-2xl bg-elevated px-3 py-3"
                          >
                            <Avatar src={call.peer?.avatar} name={call.peer?.username} size={46} />
                            <div className="min-w-0 flex-1">
                              <p className={cn("truncate font-semibold", missed ? "text-danger" : "text-ink")}>
                                {call.peer?.username || "Unknown user"}
                              </p>
                              <p className="flex items-center gap-1.5 truncate text-xs text-muted">
                                <DirectionIcon call={call} />
                                {describe(call)}
                                <span className="text-faint">
                                  · {new Date(call.startedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                                </span>
                              </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-0.5">
                              <IconButton tone="accent" label="Voice call" onClick={() => callBack(call, "audio")}>
                                <Phone size={18} />
                              </IconButton>
                              <IconButton tone="accent" label="Video call" onClick={() => callBack(call, "video")}>
                                <Video size={18} />
                              </IconButton>
                              <IconButton
                                label="Remove from history"
                                onClick={() => dispatch(deleteCallLog(call._id))}
                                className="md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
                              >
                                <Trash2 size={16} />
                              </IconButton>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ))
              )}

              {hasMore && calls.length > 0 && (
                <div className="flex justify-center py-3">
                  <Button variant="ghost" size="sm" loading={loadingMore} onClick={loadMore}>
                    Load more
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}
      </PageBody>
    </PageCard>
  );
};

export default CallsPage;
