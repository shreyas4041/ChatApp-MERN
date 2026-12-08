import React, { useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { formatDistanceToNowStrict } from "date-fns";
import {
  CalendarClock,
  CalendarPlus,
  Check,
  ClipboardList,
  Copy,
  Hash,
  MoreVertical,
  Repeat,
  Trash2,
  Video,
} from "lucide-react";
import AttendanceModal from "../components/Meeting/AttendanceModal";
import {
  cancelMeeting,
  createMeeting,
  downloadMeetingIcs,
  fetchMeetings,
  getMeetingByCode,
} from "../redux/actions/meetingActions";
import { fetchFriends } from "../redux/actions/friendRequestActions";
import {
  Alert,
  Avatar,
  Button,
  Chip,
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
  Select,
  Spinner,
  Tabs,
  cn,
} from "../components/ui";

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

const timeOf = (meeting) => meeting.scheduledFor || meeting.startedAt;

const dayLabel = (iso) => {
  if (!iso) return "Instant meetings";
  const date = new Date(iso);
  const sameDay = (offset) => {
    const other = new Date();
    other.setDate(other.getDate() + offset);
    return date.toDateString() === other.toDateString();
  };
  if (sameDay(0)) return "Today";
  if (sameDay(1)) return "Tomorrow";
  if (sameDay(-1)) return "Yesterday";
  return date.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" });
};

// datetime-local wants "YYYY-MM-DDTHH:mm" in LOCAL time.
const toLocalInput = (date) => {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

const REPEAT_LABEL = { daily: "Every day", weekly: "Every week" };

const hasAttendance = (meeting, past) =>
  (past || meeting.status === "live" || meeting.recurrence !== "none") && meeting.status !== "cancelled";

// Small overlapping faces: the host first, then the people invited.
const Faces = ({ people }) => (
  <span className="flex shrink-0 -space-x-1.5">
    {people.slice(0, 4).map((person, index) => (
      <Avatar
        key={person?._id || index}
        src={person?.avatar}
        name={person?.username}
        size={22}
        round
        className="rounded-full ring-2 ring-surface"
      />
    ))}
    {people.length > 4 && (
      <span className="relative grid h-[22px] w-[22px] place-items-center rounded-full bg-elevated text-[10px] font-bold text-muted ring-2 ring-surface">
        +{people.length - 4}
      </span>
    )}
  </span>
);

const MeetingRow = ({ meeting, past, onJoin, onMenu, onAttendance }) => {
  const when = timeOf(meeting);
  const live = meeting.status === "live";
  const cancelled = meeting.status === "cancelled";
  const upcomingAt = !past && !live && when && new Date(when) > new Date();
  const people = [meeting.host, ...(meeting.invitees || [])].filter(Boolean);

  return (
    <li
      className={cn(
        "flex items-center gap-3 rounded-2xl border bg-surface p-3 transition hover:shadow-soft sm:gap-4 sm:p-4",
        live ? "border-success/40" : "border-line",
      )}
    >
      {/* Time block */}
      <div
        className={cn(
          "grid w-14 shrink-0 place-items-center self-stretch rounded-xl py-2 text-center sm:w-20",
          live ? "bg-success/15 text-success" : "bg-accent/10 text-accent",
        )}
      >
        {when ? (
          <span className="text-sm font-extrabold leading-tight sm:text-base">
            {new Date(when).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          </span>
        ) : (
          <Video size={20} />
        )}
        {live && <span className="text-[10px] font-bold uppercase">Live</span>}
      </div>

      <div className="min-w-0 flex-1">
        <h3 className={cn("truncate font-semibold", cancelled ? "text-muted line-through" : "text-ink")}>
          {meeting.title}
        </h3>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
          <Faces people={people} />
          <span>{meeting.isHost ? "You are the host" : `Hosted by ${meeting.host?.username}`}</span>
          {meeting.invitees?.length > 0 && <span className="hidden text-faint sm:inline">· {meeting.invitees.length} invited</span>}
          <span className="hidden font-mono text-faint md:inline">· {meeting.code}</span>
        </div>
        {(live || cancelled || upcomingAt || REPEAT_LABEL[meeting.recurrence]) && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {live && (
              <Chip className="!h-5 !bg-success/15 !px-2 text-[11px] !text-success">
                {meeting.participantCount} in the room
              </Chip>
            )}
            {cancelled && <Chip className="!h-5 !px-2 text-[11px]">Cancelled</Chip>}
            {upcomingAt && (
              <Chip className="!h-5 !px-2 text-[11px]">
                {formatDistanceToNowStrict(new Date(when), { addSuffix: true })}
              </Chip>
            )}
            {REPEAT_LABEL[meeting.recurrence] && (
              <Chip className="!h-5 !px-2 text-[11px]">
                <Repeat size={11} className="mr-1 inline" />
                {REPEAT_LABEL[meeting.recurrence]}
              </Chip>
            )}
          </div>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1">
        {past ? (
          !cancelled && (
            <Button size="sm" variant="outline" onClick={() => onAttendance(meeting)} startIcon={<ClipboardList size={14} />}>
              Attendance
            </Button>
          )
        ) : (
          <>
            <Button size="sm" onClick={() => onJoin(meeting.code)}>
              {meeting.isHost && !live ? "Start" : "Join"}
            </Button>
            <IconButton size="sm" label={`More options for ${meeting.title}`} onClick={(e) => onMenu(e.currentTarget, meeting)}>
              <MoreVertical size={17} />
            </IconButton>
          </>
        )}
      </div>
    </li>
  );
};

const ActionTile = ({ icon, title, hint, primary, ...rest }) => (
  <button
    type="button"
    className={cn(
      "flex flex-col items-center gap-2 rounded-3xl p-3 text-center transition sm:flex-row sm:gap-3 sm:p-4 sm:text-left",
      "disabled:opacity-60",
      primary
        ? "bg-accent text-on-accent shadow-soft hover:brightness-110"
        : "bg-elevated hover:brightness-95 dark:hover:brightness-110",
    )}
    {...rest}
  >
    <span
      className={cn(
        "grid h-11 w-11 shrink-0 place-items-center rounded-2xl",
        primary ? "bg-on-accent/15" : "bg-surface text-accent",
      )}
    >
      {icon}
    </span>
    <span className="min-w-0">
      <span className={cn("block text-sm font-semibold sm:text-base", !primary && "text-ink")}>{title}</span>
      <span className={cn("hidden text-xs sm:block", primary ? "opacity-80" : "text-muted")}>{hint}</span>
    </span>
  </button>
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
  const [menu, setMenu] = useState(null); // { anchor, meeting }
  const [confirm, setConfirm] = useState(null);

  // schedule form
  const [title, setTitle] = useState("");
  const [when, setWhen] = useState("");
  const [invitees, setInvitees] = useState([]);
  const [waitingRoomEnabled, setWaitingRoomEnabled] = useState(false);
  const [formError, setFormError] = useState("");
  const [created, setCreated] = useState(null);
  const [recurrence, setRecurrence] = useState("none");
  const [attendanceFor, setAttendanceFor] = useState(null);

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
    setRecurrence("none");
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
        recurrence,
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

  const askCancel = (meeting) => {
    const series = meeting.recurrence && meeting.recurrence !== "none" ? " All future repeats are cancelled too." : "";
    setConfirm({
      title: `Cancel "${meeting.title}"?`,
      message: `Invited people will be notified.${series}`,
      label: "Cancel meeting",
      run: () => dispatch(cancelMeeting(meeting.code)),
    });
  };

  const list = tab === "upcoming" ? upcoming : past;

  // Group the list by day, keeping the order the list already has.
  const groups = useMemo(() => {
    const result = [];
    list.forEach((meeting) => {
      const label = dayLabel(timeOf(meeting));
      const group = result.find((item) => item.label === label);
      if (group) group.meetings.push(meeting);
      else result.push({ label, meetings: [meeting] });
    });
    return result;
  }, [list]);

  return (
    <PageCard>
      <PageBody>
        <PageHeader title="Meetings" subtitle="Video meetings for up to 6 people. Share the link to invite anyone." />

        <div className="mb-6 grid grid-cols-3 gap-2 sm:gap-3">
          <ActionTile
            primary
            icon={creating ? <Spinner size={20} /> : <Video size={22} />}
            title="New meeting"
            hint="Start one right now"
            onClick={startInstant}
            disabled={creating}
          />
          <ActionTile
            icon={<CalendarClock size={22} />}
            title="Schedule"
            hint="Pick a time, invite friends"
            onClick={openSchedule}
          />
          <ActionTile
            icon={<Hash size={22} />}
            title="Join with code"
            hint="Paste a code or link"
            onClick={() => {
              setJoinCode("");
              setJoinError("");
              setJoinOpen(true);
            }}
          />
        </div>

        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "upcoming", label: "Upcoming" },
            { value: "past", label: "Past" },
          ]}
        />

        <div className="pt-2">
          {loading && list.length === 0 ? (
            <div className="grid place-items-center py-12 text-accent">
              <Spinner size={26} />
            </div>
          ) : list.length === 0 ? (
            <EmptyState icon={<Video size={24} />} title={tab === "upcoming" ? "No upcoming meetings" : "No past meetings"}>
              {tab === "upcoming" ? "Start a meeting now or schedule one for later." : "Meetings you attend will appear here."}
            </EmptyState>
          ) : (
            groups.map((group) => (
              <section key={group.label}>
                <h2 className="px-1 pb-2 pt-4 text-xs font-semibold uppercase tracking-wide text-faint">{group.label}</h2>
                <ul className="flex flex-col gap-2">
                  {group.meetings.map((meeting) => (
                    <MeetingRow
                      key={meeting._id}
                      meeting={meeting}
                      past={tab === "past"}
                      onJoin={(code) => navigate(`/meet/${code}`)}
                      onMenu={(anchor, selected) => setMenu({ anchor, meeting: selected })}
                      onAttendance={setAttendanceFor}
                    />
                  ))}
                </ul>
              </section>
            ))
          )}
        </div>
      </PageBody>

      <Menu open={Boolean(menu)} anchorEl={menu?.anchor} onClose={() => setMenu(null)} placement="bottom-end">
        <MenuItem icon={<Copy size={17} />} onClick={() => copyLink(menu.meeting.code)}>
          Copy link
        </MenuItem>
        {menu && (
          <MenuItem icon={<CalendarPlus size={17} />} onClick={() => dispatch(downloadMeetingIcs(menu.meeting.code))}>
            Add to Calendar (.ics)
          </MenuItem>
        )}
        {menu && hasAttendance(menu.meeting, false) && (
          <MenuItem icon={<ClipboardList size={17} />} onClick={() => setAttendanceFor(menu.meeting)}>
            Attendance
          </MenuItem>
        )}
        {menu?.meeting.isHost && menu.meeting.status !== "live" && (
          <MenuItem icon={<Trash2 size={17} />} danger onClick={() => askCancel(menu.meeting)}>
            Cancel meeting
          </MenuItem>
        )}
      </Menu>

      <ConfirmDialog confirm={confirm} onClose={() => setConfirm(null)} />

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
              <Button variant="outline" startIcon={<CalendarPlus size={15} />} onClick={() => dispatch(downloadMeetingIcs(created.code))}>
                .ics Invite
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
            <Select label="Repeat" name="recurrence" value={recurrence} onChange={(e) => setRecurrence(e.target.value)}>
              <option value="none">Does not repeat</option>
              <option value="daily">Every day</option>
              <option value="weekly">Every week</option>
            </Select>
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

      {attendanceFor && <AttendanceModal meeting={attendanceFor} onClose={() => setAttendanceFor(null)} />}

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
