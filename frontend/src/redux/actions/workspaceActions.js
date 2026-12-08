import api from "../../api";
import { attempt } from "./request";
import { setActiveConversation } from "./chatActions";
import {
  BROWSE_CHANNELS_SUCCESS,
  CREATE_GROUP_SUCCESS,
  SELECT_WORKSPACE,
  UPDATE_CONVERSATION_SUCCESS,
  WORKSPACE_REMOVED,
  WORKSPACE_SAVED,
  WORKSPACES_SUCCESS,
} from "../types";

export const selectWorkspace = (id) => ({ type: SELECT_WORKSPACE, payload: id });

export const fetchWorkspaces = () => async (dispatch) => {
  const data = await attempt(async () => (await api.get("/workspaces")).data, "Could not load workspaces.");
  if (data) dispatch({ type: WORKSPACES_SUCCESS, payload: data });
};

// Every workspace change returns the whole workspace, so they share one path.
const saveWorkspace = (call) => async (dispatch) => {
  const data = await attempt(async () => (await call()).data);
  if (data) dispatch({ type: WORKSPACE_SAVED, payload: data });
  return data;
};

export const fetchWorkspace = (id) => saveWorkspace(() => api.get(`/workspaces/${id}`));
export const createWorkspace = (name) => saveWorkspace(() => api.post("/workspaces", { name }));
export const renameWorkspace = (id, name) => saveWorkspace(() => api.put(`/workspaces/${id}`, { name }));
export const joinWorkspace = (code) => saveWorkspace(() => api.post("/workspaces/join", { code }));
export const addWorkspaceMember = (id, userId, role) =>
  saveWorkspace(() => api.post(`/workspaces/${id}/members`, { userId, role }));
export const setWorkspaceRole = (id, userId, role) =>
  saveWorkspace(() => api.put(`/workspaces/${id}/members/${userId}`, { role }));
export const createWorkspaceInvite = (id) => saveWorkspace(() => api.post(`/workspaces/${id}/invite`));
export const revokeWorkspaceInvite = (id) => saveWorkspace(() => api.delete(`/workspaces/${id}/invite`));
export const saveUserGroup = (id, handle, body) =>
  saveWorkspace(() => api.put(`/workspaces/${id}/groups/${encodeURIComponent(handle)}`, body));
export const removeUserGroup = (id, handle) =>
  saveWorkspace(() => api.delete(`/workspaces/${id}/groups/${encodeURIComponent(handle)}`));
export const removeEmoji = (id, name) =>
  saveWorkspace(() => api.delete(`/workspaces/${id}/emojis/${encodeURIComponent(name)}`));

// Upload the picture first, then register its name.
export const addEmoji = (id, name, file) =>
  saveWorkspace(async () => {
    const form = new FormData();
    form.append("file", file);
    const { data } = await api.post("/files/upload", form);
    return api.post(`/workspaces/${id}/emojis`, { name, url: data.fileUrl });
  });

export const removeWorkspaceMember = (id, userId) => async (dispatch, getState) => {
  const data = await attempt(async () => (await api.delete(`/workspaces/${id}/members/${userId}`)).data);
  if (!data) return false;
  if (userId === getState().auth.user?._id) dispatch({ type: WORKSPACE_REMOVED, payload: id });
  else dispatch(fetchWorkspace(id));
  return true;
};

export const deleteWorkspace = (id) => async (dispatch) => {
  const data = await attempt(async () => (await api.delete(`/workspaces/${id}`)).data);
  if (data) dispatch({ type: WORKSPACE_REMOVED, payload: id });
  return Boolean(data);
};

// ----- Channels -----
export const browseChannels = (workspaceId, q = "") => async (dispatch) => {
  const data = await attempt(
    async () =>
      (await api.get("/channels/browse", { params: { workspace: workspaceId || undefined, q: q || undefined } }))
        .data,
    "Could not load channels.",
  );
  if (data) dispatch({ type: BROWSE_CHANNELS_SUCCESS, payload: data });
};

const openChannel = (call) => async (dispatch) => {
  const data = await attempt(async () => (await call()).data);
  if (data) {
    dispatch({ type: CREATE_GROUP_SUCCESS, payload: data });
    dispatch(setActiveConversation(data));
  }
  return data;
};

export const createChannel = (body) => openChannel(() => api.post("/channels", body));
export const joinChannel = (id) => openChannel(() => api.post(`/channels/${id}/join`));

const updateChannelWith = (call) => async (dispatch) => {
  const data = await attempt(async () => (await call()).data);
  if (data) dispatch({ type: UPDATE_CONVERSATION_SUCCESS, payload: data });
  return data;
};

export const updateChannel = (id, patch) => updateChannelWith(() => api.put(`/channels/${id}`, patch));
export const archiveChannel = (id, archived) =>
  updateChannelWith(() => api.put(`/channels/${id}/archive`, { archived }));

export const listWebhooks = (id) => () =>
  attempt(async () => (await api.get(`/channels/${id}/webhooks`)).data);
export const createWebhook = (id, nameOrPayload) => () =>
  attempt(async () => {
    const body =
      typeof nameOrPayload === "string" ? { name: nameOrPayload } : nameOrPayload;
    return (await api.post(`/channels/${id}/webhooks`, body)).data;
  });
export const deleteWebhook = (id, hookId) => () =>
  attempt(async () => (await api.delete(`/channels/${id}/webhooks/${hookId}`)).data);
