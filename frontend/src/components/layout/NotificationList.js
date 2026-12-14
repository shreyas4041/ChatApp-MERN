import React, { useState } from "react";
import { useSelector, useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import { formatDistanceToNowStrict } from "date-fns";
import {
  AlarmClock,
  CheckSquare,
  AtSign,
  Bell,
  Building2,
  CalendarClock,
  CheckCheck,
  Hash,
  MessageCircle,
  PhoneCall,
  PhoneMissed,
  Reply,
  ShieldAlert,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  deleteAllNotifications,
  deleteNotification,
  handleNotificationClick,
  markAllNotificationsAsRead,
} from "../../redux/actions/notificationActions";
import {
  acceptFriendRequest,
  declineFriendRequest,
} from "../../redux/actions/friendRequestActions";
import { Avatar, Button, ConfirmDialog, EmptyState, IconButton, Popover, Spinner, Tabs, cn } from "../ui";
import { isToday, kindOf, readableContent } from "../../utils/notifications";

// Icon, colour and name for each kind of alert.
const LOOKS = {
  friend: { icon: UserPlus, tone: "bg-accent", label: "Friends" },
  message: { icon: MessageCircle, tone: "bg-sky-500", label: "Message" },
  mention: { icon: AtSign, tone: "bg-violet-500", label: "Mention" },
  reply: { icon: Reply, tone: "bg-teal-500", label: "Reply" },
  reminder: { icon: AlarmClock, tone: "bg-amber-500", label: "Reminder" },
  task: { icon: CheckSquare, tone: "bg-indigo-500", label: "Task" },
  missedCall: { icon: PhoneMissed, tone: "bg-danger", label: "Missed call" },
  call: { icon: PhoneCall, tone: "bg-success", label: "Call" },
  meeting: { icon: CalendarClock, tone: "bg-orange", label: "Meeting" },
  channel: { icon: Hash, tone: "bg-fuchsia-500", label: "Channel" },
  workspace: { icon: Building2, tone: "bg-emerald-500", label: "Workspace" },
  security: { icon: ShieldAlert, tone: "bg-rose-500", label: "Security" },
  group: { icon: Users, tone: "bg-sky-500", label: "Group" },
};

// The sender's face with a small type badge, or just the type when nobody sent it.
const AlertIcon = ({ notification }) => {
  const { icon: Icon, tone } = LOOKS[kindOf(notification.type)];
  const person = notification.relatedUser;

  if (!person) {
    return (
      <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-full text-white", tone)}>
        <Icon size={18} />
      </span>
    );
  }
  return (
    <span className="relative shrink-0">
      <Avatar src={person.avatar} name={person.username} size={40} round />
      <span
        className={cn(
          "absolute -bottom-1 -right-1 grid h-[18px] w-[18px] place-items-center rounded-full text-white ring-2 ring-surface",
          tone,
        )}
      >
        <Icon size={10} strokeWidth={3} />
      </span>
    </span>
  );
};

const AlertRow = ({ notification, request, onOpen, onRemove, onAccept, onDecline }) => (
  <li className={cn("group relative", !notification.isRead && "bg-accent/5")}>
    <button
      type="button"
      onClick={() => onOpen(notification)}
      className="flex w-full items-start gap-3 py-3 pl-4 pr-11 text-left transition hover:bg-elevated/70"
    >
      <AlertIcon notification={notification} />
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            "line-clamp-3 break-words text-sm leading-snug",
            notification.isRead ? "text-muted" : "font-medium text-ink",
          )}
        >
          {readableContent(notification.content)}
        </span>
        <span className="mt-1 flex items-center gap-1.5 text-xs text-faint">
          {!notification.isRead && <span className="h-2 w-2 rounded-full bg-orange" />}
          {LOOKS[kindOf(notification.type)].label} ·{" "}
          {formatDistanceToNowStrict(new Date(notification.createdAt), { addSuffix: true })}
        </span>
      </span>
    </button>
    <IconButton
      size="sm"
      label="Dismiss"
      onClick={() => onRemove(notification)}
      className="absolute right-2 top-2.5 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
    >
      <X size={15} />
    </IconButton>
    {request && (
      <div className="flex gap-2 pb-3 pl-[68px] pr-4">
        <Button size="sm" onClick={() => onAccept(request)}>
          Accept
        </Button>
        <Button size="sm" variant="outline" onClick={() => onDecline(request)}>
          Decline
        </Button>
      </div>
    )}
  </li>
);

// `placement`: "right-start" opens beside the desktop rail; on phones the
// Popover automatically becomes a bottom sheet.
const NotificationList = ({ open, anchorEl, onClose, placement = "right-start" }) => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { notifications, loading, error } = useSelector((state) => state.notifications);
  const pendingRequests = useSelector((state) => state.users.pendingRequests);
  const [show, setShow] = useState("all");
  const [confirm, setConfirm] = useState(null);

  const list = notifications || [];
  const unread = list.filter((n) => !n.isRead).length;
  const visible = show === "unread" ? list.filter((n) => !n.isRead) : list;
  const sections = [
    { title: "Today", items: visible.filter((n) => isToday(n.createdAt)) },
    { title: "Earlier", items: visible.filter((n) => !isToday(n.createdAt)) },
  ].filter((section) => section.items.length > 0);

  // Friend request alerts get Accept / Decline while the request is open.
  const openRequestFor = (notification) =>
    notification.type === "friendRequest"
      ? (pendingRequests || []).find((r) => r._id === notification.relatedEntity)
      : null;

  const askClearAll = () => {
    onClose();
    setConfirm({
      title: "Delete all notifications?",
      message: "This cannot be undone.",
      label: "Delete all",
      run: () => dispatch(deleteAllNotifications()),
    });
  };

  const openAlert = (notification) => {
    dispatch(handleNotificationClick(notification, navigate));
    onClose();
  };

  return (
    <>
      <Popover
        open={open}
        anchorEl={anchorEl}
        onClose={onClose}
        placement={placement}
        className="flex h-[min(640px,80dvh)] w-full flex-col sm:w-[400px]"
      >
        <div className="flex shrink-0 items-center gap-1 px-4 pb-2 pt-3">
          <h2 className="flex-1 text-lg font-bold text-ink">Notifications</h2>
          {unread > 0 && (
            <IconButton size="sm" tone="accent" label="Mark all read" onClick={() => dispatch(markAllNotificationsAsRead())}>
              <CheckCheck size={18} />
            </IconButton>
          )}
          {list.length > 0 && (
            <IconButton size="sm" label="Clear all" onClick={askClearAll}>
              <Trash2 size={16} />
            </IconButton>
          )}
        </div>

        <div className="shrink-0 border-b border-line px-4 pb-3">
          <Tabs
            fullWidth
            value={show}
            onChange={setShow}
            tabs={[
              { value: "all", label: "All" },
              { value: "unread", label: "Unread", badge: unread },
            ]}
          />
        </div>

        <div className="scroll-thin min-h-0 flex-1 overflow-y-auto">
          {loading && list.length === 0 && (
            <div className="grid place-items-center py-8 text-accent">
              <Spinner />
            </div>
          )}
          {error && <p className="p-4 text-sm text-danger">Could not load notifications.</p>}
          {!loading && !error && visible.length === 0 && (
            <EmptyState icon={<Bell size={22} />} title="You're all caught up">
              {show === "unread"
                ? "There is nothing new to read."
                : "New messages, requests and missed calls will show up here."}
            </EmptyState>
          )}
          {sections.map((section) => (
            <section key={section.title}>
              <h3 className="px-4 pb-1 pt-3 text-xs font-semibold uppercase tracking-wide text-faint">{section.title}</h3>
              <ul>
                {section.items.map((notification) => (
                  <AlertRow
                    key={notification._id}
                    notification={notification}
                    request={openRequestFor(notification)}
                    onOpen={openAlert}
                    onRemove={(item) => dispatch(deleteNotification(item._id))}
                    onAccept={(request) => dispatch(acceptFriendRequest(request._id))}
                    onDecline={(request) => dispatch(declineFriendRequest(request._id))}
                  />
                ))}
              </ul>
            </section>
          ))}
        </div>
      </Popover>

      <ConfirmDialog confirm={confirm} onClose={() => setConfirm(null)} />
    </>
  );
};

export default NotificationList;
