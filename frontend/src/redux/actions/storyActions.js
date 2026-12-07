import api from "../../api";
import { attempt } from "./request";
import { STORIES_SUCCESS, STORY_VIEWED } from "../types";

export const fetchStories = () => async (dispatch) => {
  try {
    const { data } = await api.get("/stories");
    dispatch({ type: STORIES_SUCCESS, payload: data });
  } catch {
    /* the strip simply stays empty */
  }
};

export const createStory = ({ file, ...story }) => async (dispatch) => {
  const created = await attempt(async () => {
    const body = { ...story };
    if (file) {
      const form = new FormData();
      form.append("file", file);
      const { data } = await api.post("/files/upload", form);
      body.type = data.mimeType.startsWith("video/") ? "video" : "image";
      body.mediaUrl = data.fileUrl;
      body.mimeType = data.mimeType;
    }
    return (await api.post("/stories", body)).data;
  }, "Could not post your story.");
  if (created) dispatch(fetchStories());
  return created;
};

export const viewStory = (storyId) => async (dispatch) => {
  dispatch({ type: STORY_VIEWED, payload: storyId });
  try {
    await api.post(`/stories/${storyId}/view`);
  } catch {
    /* it will count next time */
  }
};

export const deleteStory = (storyId) => async (dispatch) => {
  const done = await attempt(async () => (await api.delete(`/stories/${storyId}`)).data);
  if (done) dispatch(fetchStories());
};
