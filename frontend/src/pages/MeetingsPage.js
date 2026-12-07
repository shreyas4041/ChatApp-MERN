import React, { useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { CalendarClock, Check, Copy, Hash, Trash2, Video } from "lucide-react";
import {
  cancelMeeting,
  createMeeting,
  fetchMeetings,
  getMeetingByCode,
} from "../redux/actions/meetingActions";
import { fetchFriends } from "../redux/actions/friendRequestActions";
import { Alert, Avatar, Button, Chip, EmptyState, Input, Modal, Spinner, Tabs, cn, PageCard, PageBody, PageHeader } from "../components/ui";

const meetingLink = (code) => `${window.location.origin}/meet/${code}`;

const copyLink = async (code) => {
  try {
    await navigator.clipboard.writeText(meetingLink(code));
    toast.success("Meeting link copied.");
  } catch (e) {
    toast.info(meetingLink(code));
  }
};

const formatWhen = (meeting) => {
  if (!meeting.scheduledFor) {
    return meeting.status === "live" ? "Started" : "Instant meeting";
  }
  return new Date(meeting.scheduledFor).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
};

// datetime-local wants "YYYY-MM-DDTHH:mm" in LOCAL time.
const toLocalInput = (date) => {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

const MeetingCard = ({ meeting, past, onJoin, onCancel }) => (
  <li className="flex flex-col gap-3 rounded-3xl bg-elevated p-4 sm:flex-row sm:items-center">
    <span
      className={cn(
        "grid h-12 w-12 shrink-0 place-items-center rounded-2xl",
        meeting.status === "live" ? "bg-success/15 text-success" : "bg-accent/10 text-accent",
      )}
    >
      {meeting.scheduledFor ? <CalendarClock size={22} /> : <Video size={22} />}
    </span>

    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="truncate font-semibold text-ink">{meeting.title}</h3>
        {meeting.status === "live" && <Chip className="!h-5 !bg-success/15 !px-2 text-[11px] !text-success">Live · {meeting.participantCount}</Chip>}
        {meeting.status === "cancelled" && <Chip className="!h-5 !px-2 text-[11px]">Cancelled</Chip>}
        {meeting.isHost && <Chip tone="accent" className="!h-5 !px-2 text-[11px]">Host</Chip>}
      </div>
      <p className="truncate text-sm text-muted">{formatWhen(meeting)}</p>
      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-faint">
        <Avatar src={meeting.host?.avatar} name={meeting.host?.username} size={16} />
        {meeting.isHost ? "You" : meeting.host?.username}
        {meeting.invitees?.length > 0 && ` · ${meeting.invitees.length} invited`}
        <span className="font-mono">· {meeting.code}</span>
      </p>
    </div>

    {!past && (
      <div className="flex shrink-0 items-center gap-2">
        <Button size="sm" variant="ghost" onClick={() => copyLink(meeting.code)} startIcon={<Copy size={14} />}>
          Link
        </Button>
        {meeting.isHost && meeting.status !== "live" && (
          <Button size="sm" variant="danger-soft" onClick={() => onCancel(meeting)} startIcon={<Trash2 size={14} />}>
            Cancel
          </Button>
        )}
        <Button size="sm" onClick={() => onJoin(meeting.code)}>
          {meeting.isHost && meeting.status !== "live" ? "Start" : "Join"}
        </Button>
      </div>
    )}
  </li>
);

const MeetingsPage = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { upcoming, past, loading } = useSelector((state) => state.meetings);
  const friends = useSelector((state) => state.users.friends);

  const [tab, setTab] = useState("upcoming");
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [creating, setCreating] = useState(false);

  // schedule form
  const [title, setTitle] = useState("");
  const [when, setWhen] = useState("");
  const [invitees, setInvitees] = useState([]);
  const [waitingRoomEnabled, setWaitingRoomEnabled] = useState(false);
  const [formError, setFormError] = useState("");
  const [created, setCreated] = useState(null);

  // join form
  const [joinCode, setJoinCode] = useState("");
  const [joinError, setJoinError] = useState("");
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    dispatch(fetchMeetings("upcoming"));
    dispatch(fetchFriends());
  }, [dispatch]);

  useEffect(() => {
    if (tab === "past") dispatch(fetchMeetings("past"));
  }, [tab, dispatch]);

  const startInstant = async () => {
    setCreating(true);
    const meeting = await dispatch(createMeeting({}));
    setCreating(false);
    if (meeting) navigate(`/meet/${meeting.code}`);
  };

  const openSchedule = () => {
    const soon = new Date(Date.now() + 60 * 60 * 1000);
    soon.setMinutes(0, 0, 0);
    setTitle("");
    setWhen(toLocalInput(soon));
    setInvitees([]);
    setFormError("");
    setCreated(null);
    setScheduleOpen(true);
  };

  const submitSchedule = async () => {
    const date = new Date(when);
    if (!when || Number.isNaN(date.getTime())) return setFormError("Pick a date and time.");
    if (date.getTime() < Date.now()) return setFormError("Pick a time in the future.");
    setFormError("");
    setCreating(true);
    const meeting = await dispatch(
      createMeeting({
        title: title.trim(),
        scheduledFor: date.toISOString(),
        inviteeIds: invitees,
        waitingRoomEnabled,
      }),
    );
    setCreating(false);
    if (meeting) setCreated(meeting);
  };

  const submitJoin = async (e) => {
    e?.preventDefault();
    setJoinError("");
    // Accept a pasted full link as well as a bare code.
    const code = joinCode.trim().split("/").pop();
    if (!code) return;
    setJoining(true);
    const { meeting, error } = await dispatch(getMeetingByCode(code));
    setJoining(false);
    if (error) return setJoinError(error);
    navigate(`/meet/${meeting.code}`);
  };

  const confirmCancel = (meeting) => {
    if (window.confirm(`Cancel "${meeting.title}"? Invited people will be notified.`)) {
      dispatch(cancelMeeting(meeting.code));
    }
  };

  const list = tab === "upcoming" ? upcoming : past;
  const sorted = useMemo(() => list, [list]);

  return (
    <PageCard>
      <PageBody>
        <PageHeader title="Meetings" subtitle="Video meetings for up to 6 people. Share the link to invite anyone." />

        <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <button
            onClick={startInstant}
            disabled={creating}
            className="flex items-center gap-3 rounded-3xl bg-accent p-4 text-left text-on-accent shadow-soft transition hover:brightness-110 disabled:opacity-60"
          >
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-on-accent/15">
              {creating ? <Spinner size={20} /> : <Video size={22} />}
            </span>
            <span>
              <span className="block font-semibold">New meeting</span>
              <span className="block text-xs opacity-80">Start one right now</span>
            </span>
          </button>
          <button
            onClick={openSchedule}
            className="flex items-center gap-3 rounded-3xl bg-elevated p-4 text-left transition hover:brightness-95 dark:hover:brightness-110"
          >
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-surface text-accent">
              <CalendarClock size={22} />
            </span>
            <span>
              <span className="block font-semibold text-ink">Schedule</span>
              <span className="block text-xs text-muted">Pick a time, invite friends</span>
            </span>
          </button>
          <button
            onClick={() => {
              setJoinCode("");
              setJoinError("");
              setJoinOpen(true);
            }}
            className="flex items-center gap-3 rounded-3xl bg-elevated p-4 text-left transition hover:brightness-95 dark:hover:brightness-110"
          >
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-surface text-accent">
              <Hash size={22} />
            </span>
            <span>
              <span className="block font-semibold text-ink">Join with code</span>
              <span className="block text-xs text-muted">Paste a code or link</span>
            </span>
          </button>
        </div>

        <div>
          <Tabs
            value={tab}
            onChange={setTab}
            tabs={[
              { value: "upcoming", label: "Upcoming" },
              { value: "past", label: "Past" },
            ]}
          />
          <div className="pt-4">
            {loading && sorted.length === 0 ? (
              <div className="grid place-items-center py-12 text-accent">
                <Spinner size={26} />
              </div>
            ) : sorted.length === 0 ? (
              <EmptyState icon={<Video size={24} />} title={tab === "upcoming" ? "No upcoming meetings" : "No past meetings"}>
                {tab === "upcoming" ? "Start a meeting now or schedule one for later." : "Meetings you attend will appear here."}
              </EmptyState>
            ) : (
              <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                {sorted.map((meeting) => (
                  <MeetingCard
                    key={meeting._id}
                    meeting={meeting}
                    past={tab === "past"}
                    onJoin={(code) => navigate(`/meet/${code}`)}
                    onCancel={confirmCancel}
                  />
                ))}
              </ul>
            )}
          </div>
        </div>
      </PageBody>

      {/* ---- Schedule ---- */}
      <Modal
        open={scheduleOpen}
        onClose={() => setScheduleOpen(false)}
        title={created ? "Meeting scheduled" : "Schedule a meeting"}
        size="md"
        footer={
          created ? (
            <>
              <Button variant="ghost" onClick={() => setScheduleOpen(false)}>
                Done
              </Button>
              <Button startIcon={<Copy size={15} />} onClick={() => copyLink(created.code)}>
                Copy link
              </Button>
            </>
          ) : (
            <>
              <Button variant="ghost" onClick={() => setScheduleOpen(false)}>
                Cancel
              </Button>
              <Button loading={creating} onClick={submitSchedule}>
                Schedule
              </Button>
            </>
          )
        }
      >
        {created ? (
          <div className="text-center">
            <span className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-success/15 text-success">
              <Check size={26} />
            </span>
            <h3 className="font-semibold text-ink">{created.title}</h3>
            <p className="mb-4 text-sm text-muted">{formatWhen(created)}</p>
            <p className="break-all rounded-xl bg-elevated px-3 py-2 font-mono text-sm text-ink">{meetingLink(created.code)}</p>
            {created.invitees.length > 0 && (
              <p className="mt-3 text-sm text-muted">
                {created.invitees.length} {created.invitees.length === 1 ? "person was" : "people were"} invited and will get a reminder 10 minutes before.
              </p>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {formError && <Alert>{formError}</Alert>}
            <Input label="Title" placeholder="Weekly sync" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
            <Input
              label="Date & time"
              type="datetime-local"
              value={when}
              min={toLocalInput(new Date())}
              onChange={(e) => setWhen(e.target.value)}
            />
            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-ink">
              <input
                type="checkbox"
                checked={waitingRoomEnabled}
                onChange={(e) => setWaitingRoomEnabled(e.target.checked)}
                className="h-4 w-4 rounded border-line text-accent"
              />
              Enable waiting room (host admits guests)
            </label>
            <div>
              <p className="mb-2 text-[13px] font-medium text-ink">
                Invite friends <span className="text-muted">({invitees.length} selected)</span>
              </p>
              {(friends || []).length === 0 ? (
                <p className="text-sm text-muted">Add friends first to invite them. You can also share the link.</p>
              ) : (
                <ul className="-mx-2 max-h-56 overflow-y-auto">
                  {friends.map((friend) => {
                    const selected = invitees.includes(friend._id);
                    return (
                      <li key={friend._id}>
                        <button
                          type="button"
                          onClick={() =>
                            setInvitees((prev) => (selected ? prev.filter((id) => id !== friend._id) : [...prev, friend._id]))
                          }
                          className="flex w-full items-center gap-3 rounded-2xl px-2 py-2 text-left transition hover:bg-elevated"
                        >
                          <Avatar src={friend.avatar} name={friend.username} size={36} />
                          <span className="flex-1 truncate font-medium text-ink">{friend.username}</span>
                          <span
                            className={cn(
                              "grid h-6 w-6 place-items-center rounded-full border-2 transition",
                              selected ? "border-accent bg-accent text-on-accent" : "border-line",
                            )}
                          >
                            {selected && <Check size={14} strokeWidth={3} />}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* ---- Join with code ---- */}
      <Modal
        open={joinOpen}
        onClose={() => setJoinOpen(false)}
        title="Join with a code"
        size="sm"
        mobileFull={false}
        footer={
          <>
            <Button variant="ghost" onClick={() => setJoinOpen(false)}>
              Cancel
            </Button>
            <Button loading={joining} disabled={!joinCode.trim()} onClick={submitJoin}>
              Join
            </Button>
          </>
        }
      >
        <form onSubmit={submitJoin} className="flex flex-col gap-4">
          {joinError && <Alert>{joinError}</Alert>}
          <Input
            label="Meeting code or link"
            placeholder="abc-defg-hij"
            autoFocus
            autoCapitalize="none"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value)}
          />
        </form>
      </Modal>
    </PageCard>
  );
};

export default MeetingsPage;
