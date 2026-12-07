import api from "../../api";
import {
  FETCH_NOTIFICATIONS_REQUEST,
  FETCH_NOTIFICATIONS_SUCCESS,
  FETCH_NOTIFICATIONS_FAIL,
  ADD_NOTIFICATION,
  MARK_NOTIFICATION_READ_SUCCESS,
  MARK_ALL_NOTIFICATIONS_READ_SUCCESS,
  CLEAR_NOTIFICATIONS,
} from "../types";
import { setActiveConversation } from "./chatActions";
import { toast } from "react-toastify";

export const fetchNotifications = () => async (dispatch) => {
  dispatch({ type: FETCH_NOTIFICATIONS_REQUEST });
  try {
    const res = await api.get("/notifications");
    dispatch({
      type: FETCH_NOTIFICATIONS_SUCCESS,
      payload: res.data,
    });
  } catch (err) {
    const errorMessage = err.response?.data?.message || err.message;
    dispatch({
      type: FETCH_NOTIFICATIONS_FAIL,
      payload: errorMessage,
    });
    // Removed error toast
  }
};

export const markNotificationAsRead = (notificationId) => async (dispatch) => {
  try {
    await api.put(`/notifications/mark-as-read/${notificationId}`);
    dispatch({
      type: MARK_NOTIFICATION_READ_SUCCESS,
      payload: { notificationId },
    });
    toast.success("Notification marked as read.", {
      position: "top-right",
    });
  } catch (err) {
    const errorMessage = err.response?.data?.message || err.message;
    console.error("Error marking notification as read:", errorMessage);
    // Removed error toast
  }
};

export const markAllNotificationsAsRead = () => async (dispatch) => {
  try {
    await api.put("/notifications/mark-as-read");
    dispatch({
      type: MARK_ALL_NOTIFICATIONS_READ_SUCCESS,
    });
    toast.success("All notifications marked as read!", {
      position: "top-right",
    });
  } catch (err) {
    const errorMessage = err.response?.data?.message || err.message;
    console.error("Error marking all notifications as read:", errorMessage);
    // Removed error toast
  }
};

export const deleteAllNotifications = () => async (dispatch) => {
  try {
    await api.delete("/notifications/delete-all");
    dispatch({ type: CLEAR_NOTIFICATIONS });
    toast.success("All notifications deleted successfully!", {
      position: "top-right",
    });
  } catch (err) {
    const errorMessage = err.response?.data?.message || err.message;
    console.error(errorMessage);
    // Removed error toast
  }
};

export const addNotification = (notification) => (dispatch, getState) => {
  const { chat } = getState();
  if (
    notification.type === "newMessage" &&
    chat.activeConversation?._id === notification.relatedEntity
  ) {
    console.log(
      "New message for active conversation, not showing notification."
    );
    return;
  }

  dispatch({
    type: ADD_NOTIFICATION,
    payload: notification,
  });

  let message;
  switch (notification.type) {
    case "friendRequest":
      message = `${notification.relatedUser?.username} sent you a friend request!`;
      break;
    case "friendRequestAccepted":
      message = `${notification.relatedUser?.username} accepted your friend request!`;
      break;
    case "newMessage":
      message = `New message from ${notification.relatedUser?.username}!`;
      break;
    case "callMissed":
      message = `Missed a call from ${notification.relatedUser?.username}!`;
      break;
    case "groupMemberAdded":
      message = `You were added to the group "${notification.content}"!`;
      break;
    case "groupRenamed":
      message = `Group renamed to "${notification.content}"!`;
      break;
    case "groupMemberRemoved":
      message = `${notification.content}`;
      break;
    case "groupLeave":
      message = `${notification.content}`;
      break;
    case "groupDeleted":
      message = `${notification.content}`;
      break;
    default:
      message = `You have a new notification from ${
        notification.sender?.username || "Unknown"
      }.`;
      break;
  }
  toast.info(message, {
    position: "top-right",
  });
};

export const handleNotificationClick =
  (notification, navigate) => async (dispatch, getState) => {
    if (!notification.isRead) {
      dispatch({
        type: MARK_NOTIFICATION_READ_SUCCESS,
        payload: { notificationId: notification._id },
      });
      dispatch(markNotificationAsRead(notification._id));
    }

    switch (notification.type) {
      case "friendRequest":
      case "friendRequestAccepted":
      case "friendRequestDeclined":
        if (navigate) {
          navigate(notification.type === "friendRequest" ? "/contacts?tab=requests" : "/contacts");
        }
        break;
      case "meetingInvite":
      case "meetingReminder":
      case "meetingCancelled":
        if (navigate) navigate("/meetings");
        break;
      case "callMissed":
        if (navigate) navigate("/calls");
        break;
      case "newMessage":
        const conversationId = notification.relatedEntity;
        if (conversationId) {
          const { chat } = getState();
          const conversation = chat.conversations.find(
            (c) => c._id === conversationId
          );

          if (conversation) {
            dispatch(setActiveConversation(conversation));
            if (navigate) navigate("/chat");
          } else {
            console.warn(
              `Conversation ${conversationId} not found in state for new message notification.`
            );
            if (navigate) navigate("/chat");
          }
        }
        break;
      case "groupMemberAdded":
      case "groupJoin":
      case "groupLeave":
      case "groupMemberRemoved":
      case "groupRenamed":
      case "groupDeleted":
        const groupConversationId = notification.relatedEntity;
        if (groupConversationId) {
          const { chat } = getState();
          const conversation = chat.conversations.find(
            (c) => c._id === groupConversationId
          );
          if (conversation) {
            dispatch(setActiveConversation(conversation));
            if (navigate) navigate("/chat");
          } else if (notification.type === "groupDeleted") {
            console.log("Notification for deleted group clicked.");
            if (navigate) navigate("/chat");
          } else {
            console.warn(
              `Group Conversation ${groupConversationId} not found in state for group notification.`
            );
            if (navigate) navigate("/chat");
          }
        }
        break;
      default:
        console.log(
          "Notification clicked: Unknown type. No specific navigation implemented."
        );
    }
  };

export const clearNotifications = () => ({
  type: CLEAR_NOTIFICATIONS,
});
