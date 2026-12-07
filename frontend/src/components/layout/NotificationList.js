import React from "react";
import { useSelector, useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import { formatDistanceToNowStrict } from "date-fns";
import {
  Bell,
  PhoneMissed,
  Trash2,
  UserPlus,
  Users,
  MessageCircle,
} from "lucide-react";
import {
  handleNotificationClick,
  markAllNotificationsAsRead,
  deleteAllNotifications,
} from "../../redux/actions/notificationActions";
import {
  acceptFriendRequest,
  declineFriendRequest,
} from "../../redux/actions/friendRequestActions";
import { Avatar, Button, EmptyState, Popover, Spinner, cn } from "../ui";

const iconFor = (type) => {
  switch (type) {
    case "friendRequest":
    case "friendRequestAccepted":
    case "friendRequestDeclined":
      return <UserPlus size={18} />;
    case "newMessage":
      return <MessageCircle size={18} />;
    case "callMissed":
      return <PhoneMissed size={18} />;
    case "groupInvite":
    case "groupMemberAdded":
    case "userAddedToGroup":
    case "groupJoin":
    case "groupLeave":
    case "groupMemberRemoved":
    case "groupRenamed":
    case "groupDeleted":
      return <Users size={18} />;
    default:
      return <Bell size={18} />;
  }
};

// `placement`: "right-end" opens beside the desktop rail; on phones the
// Popover automatically becomes a bottom sheet.
const NotificationList = ({ open, anchorEl, onClose, placement = "right-end" }) => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { notifications, loading, error } = useSelector((state) => state.notifications);
  const pendingRequests = useSelector((state) => state.users.pendingRequests);
  const list = notifications || [];

  // Friend request alerts get Accept / Decline while the request is open.
  const openRequestFor = (notification) =>
    notification.type === "friendRequest"
      ? (pendingRequests || []).find((r) => r._id === notification.relatedEntity)
      : null;

  const handleClearAll = () => {
    if (window.confirm("Delete all notifications? This cannot be undone.")) {
      dispatch(deleteAllNotifications());
    }
  };

  const open_ = (notification) => {
    dispatch(handleNotificationClick(notification, navigate));
    onClose();
  };

  return (
    <Popover
      open={open}
      anchorEl={anchorEl}
      onClose={onClose}
      placement={placement}
      className="flex max-h-[min(520px,75dvh)] w-full flex-col sm:w-[380px]"
    >
      <div className="flex shrink-0 items-center justify-between px-4 py-3">
        <h2 className="text-base font-semibold text-ink">Notifications</h2>
        {!loading && list.some((n) => !n.isRead) && (
          <Button variant="ghost" size="sm" onClick={() => dispatch(markAllNotificationsAsRead())}>
            Mark all read
          </Button>
        )}
      </div>

      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto border-t border-line">
        {loading && list.length === 0 && (
          <div className="grid place-items-center py-8 text-accent">
            <Spinner />
          </div>
        )}
        {error && <p className="p-4 text-sm text-danger">Could not load notifications.</p>}
        {!loading && !error && list.length === 0 && (
          <EmptyState icon={<Bell size={22} />} title="You're all caught up">
            New messages, requests and missed calls will show up here.
          </EmptyState>
        )}
        {list.map((notification) => {
          const request = openRequestFor(notification);
          return (
            <div
              key={notification._id}
              className={cn(
                "border-b border-line/60 last:border-0",
                !notification.isRead && "bg-accent/5",
              )}
            >
              <button
                type="button"
                onClick={() => open_(notification)}
                className="flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-elevated"
              >
                {notification.relatedUser?.avatar ? (
                  <Avatar
                    src={notification.relatedUser.avatar}
                    name={notification.relatedUser.username}
                    size={36}
                  />
                ) : (
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">
                    {iconFor(notification.type)}
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span
                    className={cn(
                      "block text-sm leading-snug",
                      notification.isRead ? "text-muted" : "font-semibold text-ink",
                    )}
                  >
                    {notification.content}
                  </span>
                  <span className="mt-0.5 block text-xs text-faint">
                    {formatDistanceToNowStrict(new Date(notification.createdAt), {
                      addSuffix: true,
                    })}
                  </span>
                </span>
                {!notification.isRead && (
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-orange" />
                )}
              </button>
              {request && (
                <div className="flex gap-2 pb-3 pl-[64px] pr-4">
                  <Button size="sm" onClick={() => dispatch(acceptFriendRequest(request._id))}>
                    Accept
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => dispatch(declineFriendRequest(request._id))}>
                    Decline
                  </Button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {!loading && list.length > 0 && (
        <div className="shrink-0 border-t border-line p-2 text-center">
          <Button variant="danger-soft" size="sm" onClick={handleClearAll} startIcon={<Trash2 size={14} />}>
            Clear all
          </Button>
        </div>
      )}
    </Popover>
  );
};

export default NotificationList;
