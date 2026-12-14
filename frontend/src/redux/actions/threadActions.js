import { toast } from "react-toastify";
import api from "../../api";
import { attempt } from "./request";
import { setActiveConversation, getMessagesAround, fetchConversations } from "./chatActions";
import {
  ACTIVITY_REQUEST,
  ACTIVITY_SUCCESS,
  OPEN_THREAD,
  REMINDER_REMOVED,
  REMINDERS_SUCCESS,
  THREAD_LOADED,
  CLOSE_THREAD,
} from "../types";
import { SHOW_CHAT_EVENT } from "../../utils/chat";

export const openThread = (rootId, conversationId) => async (dispatch) => {
  dispatch({ type: OPEN_THREAD, payload: { rootId, conversationId } });
  const data = await attempt(
    async () => (await api.get(`/messages/${rootId}/thread`)).data,
    "Could not open the thread.",
  );
  if (data) dispatch({ type: THREAD_LOADED, payload: data });
  else dispatch({ type: CLOSE_THREAD });
};

export const closeThread = () => ({ type: CLOSE_THREAD });

// Opens a message wherever it lives: in the chat, or inside its thread.
export const goToMessage = (message, navigate) => async (dispatch, getState) => {
  const conversationId = message.conversation?._id || message.conversation;
  let conversation = getState().chat.conversations.find((c) => c._id === conversationId);
  if (!conversation) {
    await dispatch(fetchConversations());
    conversation = getState().chat.conversations.find((c) => c._id === conversationId);
  }
  if (!conversation) {
    toast.info("That chat is archived or no longer available.");
    return;
  }
  navigate?.("/chat");
  window.dispatchEvent(new Event(SHOW_CHAT_EVENT));
  if (getState().chat.activeConversation?._id !== conversationId) {
    dispatch(setActiveConversation(conversation));
  }
  if (message.threadRoot) dispatch(openThread(message.threadRoot, conversationId));
  else if (message._id) setTimeout(() => dispatch(getMessagesAround(conversationId, message._id)), 50);
};

export const fetchActivity = () => async (dispatch) => {
  dispatch({ type: ACTIVITY_REQUEST });
  const data = await attempt(async () => (await api.get("/messages/activity")).data);
  dispatch({ type: ACTIVITY_SUCCESS, payload: data || { mentions: [], threads: [] } });
};

export const fetchReminders = () => async (dispatch) => {
  const data = await attempt(async () => (await api.get("/messages/reminders")).data);
  if (data) dispatch({ type: REMINDERS_SUCCESS, payload: data });
};

export const createReminder = (reminder) => async () => {
  const data = await attempt(
    async () => (await api.post("/messages/reminders", reminder)).data,
    "Could not set the reminder.",
  );
  if (data) toast.success(`I'll remind you ${new Date(data.remindAt).toLocaleString()}.`);
  return data;
};

export const cancelReminder = (id) => async (dispatch) => {
  const data = await attempt(async () => (await api.delete(`/messages/reminders/${id}`)).data);
  if (data) dispatch({ type: REMINDER_REMOVED, payload: id });
};
