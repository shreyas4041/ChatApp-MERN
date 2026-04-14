import {
  FETCH_NOTIFICATIONS_REQUEST,
  FETCH_NOTIFICATIONS_SUCCESS,
  FETCH_NOTIFICATIONS_FAIL,
  ADD_NOTIFICATION,
  MARK_NOTIFICATION_READ_SUCCESS,
  MARK_ALL_NOTIFICATIONS_READ_SUCCESS,
  CLEAR_NOTIFICATIONS,
  MARK_NOTIFICATIONS_AS_READ,
} from "../types";

const initialState = {
  notifications: [],
  loading: false,
  error: null,
  unreadCount: 0,
};

export default function notificationReducer(state = initialState, action) {
  const { type, payload } = action;

  switch (type) {
    case FETCH_NOTIFICATIONS_REQUEST:
      return { ...state, loading: true, error: null };

    case FETCH_NOTIFICATIONS_SUCCESS:
      const unread = payload.filter((n) => !n.isRead).length;
      return {
        ...state,
        notifications: payload,
        loading: false,
        error: null,
        unreadCount: unread,
      };

    case ADD_NOTIFICATION:
      const newNotification = payload;

      if (
        (state.notifications || []).find((n) => n._id === newNotification._id)
      ) {
        return state;
      }
      return {
        ...state,
        notifications: [newNotification, ...state.notifications],
        unreadCount: state.unreadCount + 1,
      };

    case MARK_NOTIFICATION_READ_SUCCESS:
      const notificationToMark = (state.notifications || []).find(
        (n) => n._id === payload.notificationId
      );

      const decrementCount = notificationToMark && !notificationToMark.isRead;

      return {
        ...state,
        notifications: (state.notifications || []).map((notification) =>
          notification._id === payload.notificationId
            ? { ...notification, isRead: true }
            : notification
        ),
        unreadCount: decrementCount ? state.unreadCount - 1 : state.unreadCount,
      };

    case MARK_ALL_NOTIFICATIONS_READ_SUCCESS:
      return {
        ...state,
        notifications: state.notifications.map((notification) => ({
          ...notification,
          isRead: true,
        })),
        unreadCount: 0,
      };

    case FETCH_NOTIFICATIONS_FAIL:
      return { ...state, loading: false, error: payload };

    case CLEAR_NOTIFICATIONS:
      return initialState;
    case MARK_NOTIFICATIONS_AS_READ:
      return {
        ...state,
        notifications: state.notifications.map((notif) =>
          payload.notificationId
            ? notif._id === payload.notificationId
              ? { ...notif, isRead: true }
              : notif
            : { ...notif, isRead: true }
        ),
      };
    default:
      return state;
  }
}
