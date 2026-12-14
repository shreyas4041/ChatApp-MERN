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
import { useTranslation } from "../i18n";

const meetingLink = (code) => `${window.location.origin}/meet/${code}`;

const copyLink = async (code, t) => {
  try {
    await navigator.clipboard.writeText(meetingLink(code));
    toast.success(t("meet.linkCopied"));
  } catch (e) {
    toast.info(meetingLink(code));
  }
};

const formatWhen = (meeting, t) => {
  if (!meeting.scheduledFor) {
    return t(meeting.status === "live" ? "meet.started" : "meet.instant");
  }
  return new Date(meeting.scheduledFor).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
};

const timeOf = (meeting) => meeting.scheduledFor || meeting.startedAt;

const dayLabel = (iso, t) => {
  if (!iso) return t("meet.instantPlural");
  const date = new Date(iso);
  const sameDay = (offset) => {
    const other = new Date();
    other.setDate(other.getDate() + offset);
    return date.toDateString() === other.toDateString();
  };
  if (sameDay(0)) return t("meet.today");
  if (sameDay(1)) return t("meet.tomorrow");
  if (sameDay(-1)) return t("meet.yesterday");
  return date.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" });
};

// datetime-local wants "YYYY-MM-DDTHH:mm" in LOCAL time.
const toLocalInput = (date) => {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

const REPEAT_LABEL = { daily: "meet.everyDay", weekly: "meet.everyWeek" };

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
  const { t } = useTranslation();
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
        {live && <span className="text-[10px] font-bold uppercase">{t("meet.live")}</span>}
      </div>

      <div className="min-w-0 flex-1">
        <h3 className={cn("truncate font-semibold", cancelled ? "text-muted line-through" : "text-ink")}>
          {meeting.title}
        </h3>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
          <Faces people={people} />
          <span>{meeting.isHost ? t("meet.youHost") : t("meet.hostedBy", { name: meeting.host?.username })}</span>
          {meeting.invitees?.length > 0 && <span className="hidden text-faint sm:inline">· {meeting.invitees.length} {t("meet.invited")}</span>}
          <span className="hidden font-mono text-faint md:inline">· {meeting.code}</span>
        </div>
        {(live || cancelled || upcomingAt || REPEAT_LABEL[meeting.recurrence]) && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {live && (
              <Chip className="!h-5 !bg-success/15 !px-2 text-[11px] !text-success">
                {meeting.participantCount} {t("meet.inRoom")}
              </Chip>
            )}
            {cancelled && <Chip className="!h-5 !px-2 text-[11px]">{t("meet.cancelled")}</Chip>}
            {upcomingAt && (
              <Chip className="!h-5 !px-2 text-[11px]">
                {formatDistanceToNowStrict(new Date(when), { addSuffix: true })}
              </Chip>
            )}
            {REPEAT_LABEL[meeting.recurrence] && (
              <Chip className="!h-5 !px-2 text-[11px]">
                <Repeat size={11} className="mr-1 inline" />
                {t(REPEAT_LABEL[meeting.recurrence])}
              </Chip>
            )}
          </div>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1">
        {past ? (
          !cancelled && (
            <Button size="sm" variant="outline" onClick={() => onAttendance(meeting)} startIcon={<ClipboardList size={14} />}>
              {t("meet.attendance")}
            </Button>
          )
        ) : (
          <>
            <Button size="sm" onClick={() => onJoin(meeting.code)}>
              {meeting.isHost && !live ? t("meet.start") : t("meet.join")}
            </Button>
            <IconButton size="sm" label={t("meet.moreOptions", { title: meeting.title })} onClick={(e) => onMenu(e.currentTarget, meeting)}>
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
  const { t } = useTranslation();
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
    if (!when || Number.isNaN(date.getTime())) return setFormError(t("meet.pickDate"));
    if (date.getTime() < Date.now()) return setFormError(t("meet.pickFuture"));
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
      title: t("meet.cancelConfirm", { title: meeting.title }),
      message: `${t("meet.cancelNotice")}${series}`,
      label: t("meet.cancel"),
      run: () => dispatch(cancelMeeting(meeting.code)),
    });
  };

  const list = tab === "upcoming" ? upcoming : past;

  // Group the list by day, keeping the order the list already has.
  const groups = useMemo(() => {
    const result = [];
    list.forEach((meeting) => {
      const label = dayLabel(timeOf(meeting), t);
      const group = result.find((item) => item.label === label);
      if (group) group.meetings.push(meeting);
      else result.push({ label, meetings: [meeting] });
    });
    return result;
  }, [list, t]);

  return (
    <PageCard>
      <PageBody>
        <PageHeader title={t("meet.title")} subtitle={t("meet.subtitle")} />

        <div className="mb-6 grid grid-cols-3 gap-2 sm:gap-3">
          <ActionTile
            primary
            icon={creating ? <Spinner size={20} /> : <Video size={22} />}
            title={t("meet.new")}
            hint={t("meet.startNow")}
            onClick={startInstant}
            disabled={creating}
          />
          <ActionTile
            icon={<CalendarClock size={22} />}
            title={t("meet.schedule")}
            hint={t("meet.scheduleHint")}
            onClick={openSchedule}
          />
          <ActionTile
            icon={<Hash size={22} />}
            title={t("meet.joinWithCode")}
            hint={t("meet.pasteCode")}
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
            { value: "upcoming", label: t("meet.upcoming") },
            { value: "past", label: t("meet.past") },
          ]}
        />

        <div className="pt-2">
          {loading && list.length === 0 ? (
            <div className="grid place-items-center py-12 text-accent">
              <Spinner size={26} />
            </div>
          ) : list.length === 0 ? (
            <EmptyState icon={<Video size={24} />} title={tab === "upcoming" ? t("meet.noUpcoming") : t("meet.noPast")}>
              {tab === "upcoming" ? t("meet.upcomingHint") : t("meet.pastHint")}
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
        <MenuItem icon={<Copy size={17} />} onClick={() => copyLink(menu.meeting.code, t)}>
          {t("meet.copyLink")}
        </MenuItem>
        {menu && (
          <MenuItem icon={<CalendarPlus size={17} />} onClick={() => dispatch(downloadMeetingIcs(menu.meeting.code))}>
            {t("meet.addCalendar")}
          </MenuItem>
        )}
        {menu && hasAttendance(menu.meeting, false) && (
          <MenuItem icon={<ClipboardList size={17} />} onClick={() => setAttendanceFor(menu.meeting)}>
            {t("meet.attendance")}
          </MenuItem>
        )}
        {menu?.meeting.isHost && menu.meeting.status !== "live" && (
          <MenuItem icon={<Trash2 size={17} />} danger onClick={() => askCancel(menu.meeting)}>
            {t("meet.cancel")}
          </MenuItem>
        )}
      </Menu>

      <ConfirmDialog confirm={confirm} onClose={() => setConfirm(null)} />

      {/* ---- Schedule ---- */}
      <Modal
        open={scheduleOpen}
        onClose={() => setScheduleOpen(false)}
        title={created ? t("meet.scheduled") : t("meet.scheduleTitle")}
        size="md"
        footer={
          created ? (
            <>
              <Button variant="ghost" onClick={() => setScheduleOpen(false)}>
                {t("meet.done")}
              </Button>
              <Button variant="outline" startIcon={<CalendarPlus size={15} />} onClick={() => dispatch(downloadMeetingIcs(created.code))}>
                {t("meet.icsInvite")}
              </Button>
              <Button startIcon={<Copy size={15} />} onClick={() => copyLink(created.code, t)}>
                {t("meet.copyLink")}
              </Button>
            </>
          ) : (
            <>
              <Button variant="ghost" onClick={() => setScheduleOpen(false)}>
                {t("common.cancel")}
              </Button>
              <Button loading={creating} onClick={submitSchedule}>
                {t("meet.schedule")}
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
            <p className="mb-4 text-sm text-muted">{formatWhen(created, t)}</p>
            <p className="break-all rounded-xl bg-elevated px-3 py-2 font-mono text-sm text-ink">{meetingLink(created.code)}</p>
            {created.invitees.length > 0 && (
              <p className="mt-3 text-sm text-muted">
                {t("meet.invitedReminder", { count: created.invitees.length })}
              </p>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {formError && <Alert>{formError}</Alert>}
            <Input label={t("meet.fieldTitle")} placeholder={t("meet.titlePlaceholder")} maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
            <Input
              label={t("meet.dateTime")}
              type="datetime-local"
              value={when}
              min={toLocalInput(new Date())}
              onChange={(e) => setWhen(e.target.value)}
            />
            <Select label={t("meet.repeat")} name="recurrence" value={recurrence} onChange={(e) => setRecurrence(e.target.value)}>
              <option value="none">{t("meet.noRepeat")}</option>
              <option value="daily">{t("meet.everyDay")}</option>
              <option value="weekly">{t("meet.everyWeek")}</option>
            </Select>
            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-ink">
              <input
                type="checkbox"
                checked={waitingRoomEnabled}
                onChange={(e) => setWaitingRoomEnabled(e.target.checked)}
                className="h-4 w-4 rounded border-line text-accent"
              />
              {t("meet.waitingRoomOption")}
            </label>
            <div>
              <p className="mb-2 text-[13px] font-medium text-ink">
                {t("meet.inviteFriends")} <span className="text-muted">({t("chat.selectedCount", { count: invitees.length })})</span>
              </p>
              {(friends || []).length === 0 ? (
                <p className="text-sm text-muted">{t("meet.addFriendsFirst")}</p>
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
        title={t("meet.joinCodeTitle")}
        size="sm"
        mobileFull={false}
        footer={
          <>
            <Button variant="ghost" onClick={() => setJoinOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button loading={joining} disabled={!joinCode.trim()} onClick={submitJoin}>
              {t("meet.join")}
            </Button>
          </>
        }
      >
        <form onSubmit={submitJoin} className="flex flex-col gap-4">
          {joinError && <Alert>{joinError}</Alert>}
          <Input
            label={t("meet.codeLabel")}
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
