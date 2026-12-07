import React, { useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useSearchParams } from "react-router-dom";
import {
  MoreVertical,
  Phone,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  PhoneCall,
  Search,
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
import { fetchFriends } from "../redux/actions/friendRequestActions";
import {
  Avatar,
  Button,
  ConfirmDialog,
  EmptyState,
  IconButton,
  Input,
  Menu,
  MenuItem,
  Modal,
  PageBody,
  PageCard,
  PageHeader,
  Spinner,
  Tabs,
  cn,
} from "../components/ui";
import RecordingsTab from "../components/Call/RecordingsTab";

const MISSED = ["missed", "cancelled", "busy"];

const isMissed = (call) => MISSED.includes(call.status) && call.direction === "incoming";

const formatDuration = (seconds) => {
  if (!seconds) return "";
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (m >= 60) return `${Math.floor(m / 60)}h ${m % 60}m`;
  return m ? `${m}m ${s}s` : `${s}s`;
};

const timeLabel = (call) =>
  new Date(call.startedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

const dayLabel = (iso) => {
  const date = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return "Today";
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return date.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" });
};

// What to show in the subtitle, e.g. "Missed video call" / "Outgoing voice call · 3m 12s".
const describe = (call) => {
  const video = call.callType === "video";
  const kind = video ? "video" : "voice";
  const Kind = video ? "Video" : "Voice";
  if (isMissed(call)) return `Missed ${kind} call`;
  if (call.status === "rejected") {
    return call.direction === "outgoing" ? `${Kind} call declined` : `Declined ${kind} call`;
  }
  if (call.direction === "outgoing" && MISSED.includes(call.status)) {
    return call.status === "busy" ? "Busy" : call.status === "cancelled" ? `Cancelled ${kind} call` : "No answer";
  }
  const base = call.direction === "outgoing" ? "Outgoing" : "Incoming";
  const length = formatDuration(call.duration);
  return `${base} ${kind} call${length ? ` · ${length}` : ""}`;
};

const DirectionIcon = ({ call }) => {
  if (isMissed(call)) return <PhoneMissed size={14} className="shrink-0 text-danger" />;
  if (call.direction === "outgoing") return <PhoneOutgoing size={14} className="shrink-0 text-muted" />;
  return <PhoneIncoming size={14} className="shrink-0 text-success" />;
};

const CallRow = ({ call, onCall, onRemove, onMenu }) => {
  const video = call.callType === "video";
  return (
    <li className="group flex min-w-0 items-center gap-3 px-3 py-3 transition hover:bg-elevated/60 sm:px-4">
      <Avatar src={call.peer?.avatar} name={call.peer?.username} size={44} />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <p className={cn("truncate font-semibold", isMissed(call) ? "text-danger" : "text-ink")}>
            {call.peer?.username || "Unknown user"}
          </p>
          <span className="shrink-0 text-xs text-faint sm:hidden">{timeLabel(call)}</span>
        </div>
        <p className="flex items-center gap-1.5 text-xs text-muted">
          <DirectionIcon call={call} />
          <span className="truncate">{describe(call)}</span>
        </p>
      </div>
      <time dateTime={call.startedAt} className="hidden shrink-0 text-xs text-faint sm:block">
        {timeLabel(call)}
      </time>

      {/* Wide screens: every action is one click away. */}
      <div className="hidden shrink-0 items-center gap-1 sm:flex">
        <IconButton tone="accent" label="Voice call" onClick={() => onCall(call.peer, "audio")}>
          <Phone size={18} />
        </IconButton>
        <IconButton tone="accent" label="Video call" onClick={() => onCall(call.peer, "video")}>
          <Video size={18} />
        </IconButton>
        <IconButton
          label="Remove from history"
          onClick={() => onRemove(call)}
          className="md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
        >
          <Trash2 size={16} />
        </IconButton>
      </div>

      {/* Phones: call back the same way, the rest sits in a menu. */}
      <div className="flex shrink-0 items-center sm:hidden">
        <IconButton tone="accent" label="Call back" onClick={() => onCall(call.peer, video ? "video" : "audio")}>
          {video ? <Video size={19} /> : <Phone size={19} />}
        </IconButton>
        <IconButton size="sm" label="Call options" onClick={(e) => onMenu(e.currentTarget, call)}>
          <MoreVertical size={17} />
        </IconButton>
      </div>
    </li>
  );
};

// Friends you can ring straight away, online ones first.
const CallPicker = ({ friends, onCall }) => {
  const [term, setTerm] = useState("");
  const list = useMemo(() => {
    const needle = term.trim().toLowerCase();
    return (friends || [])
      .filter((f) => `${f.username} ${f.firstName || ""} ${f.lastName || ""}`.toLowerCase().includes(needle))
      .sort((a, b) => Number(b.online) - Number(a.online) || a.username.localeCompare(b.username));
  }, [friends, term]);

  if (!friends?.length) {
    return <p className="py-3 text-sm text-muted">Add friends in People, then you can call them from here.</p>;
  }

  return (
    <>
      <Input
        placeholder="Search friends"
        aria-label="Search friends to call"
        startIcon={<Search size={16} />}
        value={term}
        onChange={(e) => setTerm(e.target.value)}
        wrapperClassName="mb-2"
      />
      {list.length === 0 && <p className="py-3 text-sm text-muted">No friend matches that.</p>}
      <ul className="scroll-thin max-h-[52dvh] overflow-y-auto">
        {list.map((friend) => (
          <li key={friend._id} className="flex items-center gap-3 py-2">
            <Avatar src={friend.avatar} name={friend.username} size={36} presence={friend.online ? "online" : "offline"} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink">{friend.username}</p>
              <p className="truncate text-xs text-faint">{friend.online ? "Online" : "Offline"}</p>
            </div>
            <IconButton size="sm" tone="accent" label={`Voice call ${friend.username}`} onClick={() => onCall(friend, "audio")}>
              <Phone size={16} />
            </IconButton>
            <IconButton size="sm" tone="accent" label={`Video call ${friend.username}`} onClick={() => onCall(friend, "video")}>
              <Video size={16} />
            </IconButton>
          </li>
        ))}
      </ul>
    </>
  );
};

const CallsPage = () => {
  const dispatch = useDispatch();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get("tab") === "recordings" ? "recordings" : null;
  const currentUser = useSelector((state) => state.auth.user);
  const friends = useSelector((state) => state.users.friends);
  const { calls, filter, loading, loadingMore, hasMore, error } = useSelector((state) => state.callHistory);
  const unseenMissed = useSelector((state) => state.callHistory.unseenMissed);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [menu, setMenu] = useState(null); // { anchor, call }
  const [confirm, setConfirm] = useState(null);

  useEffect(() => {
    dispatch(fetchCallHistory("all"));
    dispatch(fetchFriends());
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

  const startCall = (peer, type) => {
    if (!peer?._id) return;
    setPickerOpen(false);
    dispatch(initiateCallAction(peer, currentUser, type));
  };

  const removeCall = (call) => dispatch(deleteCallLog(call._id));

  const askClear = () =>
    setConfirm({
      title: "Clear call history?",
      message: "This removes every call from your list. The other person's history is not changed.",
      label: "Clear all",
      run: () => dispatch(clearCallHistory()),
    });

  const loadMore = () => {
    const last = calls[calls.length - 1];
    if (last) dispatch(fetchCallHistory(filter, last.startedAt));
  };

  return (
    <PageCard>
      <PageBody>
        <PageHeader
          title="Calls"
          subtitle="Your call history and saved recordings."
          actions={
            <>
              {!activeTab && calls.length > 0 && (
                <Button size="sm" variant="ghost" startIcon={<Trash2 size={15} />} onClick={askClear}>
                  Clear all
                </Button>
              )}
              <Button size="sm" className="lg:hidden" startIcon={<PhoneCall size={15} />} onClick={() => setPickerOpen(true)}>
                New call
              </Button>
            </>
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
          <div className="grid items-start gap-6 pt-3 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="min-h-[300px] min-w-0">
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
                    <h2 className="px-1 pb-2 pt-3 text-xs font-semibold uppercase tracking-wide text-faint">{group.label}</h2>
                    <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line">
                      {group.calls.map((call) => (
                        <CallRow
                          key={call._id}
                          call={call}
                          onCall={startCall}
                          onRemove={removeCall}
                          onMenu={(anchor, selected) => setMenu({ anchor, call: selected })}
                        />
                      ))}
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

            <aside className="mt-3 hidden rounded-2xl border border-line p-4 lg:block">
              <h2 className="mb-3 text-sm font-bold text-ink">Start a call</h2>
              <CallPicker friends={friends} onCall={startCall} />
            </aside>
          </div>
        )}
      </PageBody>

      <Modal open={pickerOpen} onClose={() => setPickerOpen(false)} title="Start a call" size="sm" mobileFull={false}>
        <CallPicker friends={friends} onCall={startCall} />
      </Modal>

      <Menu open={Boolean(menu)} anchorEl={menu?.anchor} onClose={() => setMenu(null)} placement="bottom-end">
        <MenuItem icon={<Phone size={17} />} onClick={() => startCall(menu.call.peer, "audio")}>
          Voice call
        </MenuItem>
        <MenuItem icon={<Video size={17} />} onClick={() => startCall(menu.call.peer, "video")}>
          Video call
        </MenuItem>
        <MenuItem icon={<Trash2 size={17} />} danger onClick={() => removeCall(menu.call)}>
          Remove from history
        </MenuItem>
      </Menu>

      <ConfirmDialog confirm={confirm} onClose={() => setConfirm(null)} />
    </PageCard>
  );
};

export default CallsPage;
