import { LOGOUT, STORIES_SUCCESS, STORY_VIEWED } from "../types";

const initialState = { groups: [] };

export default function storyReducer(state = initialState, { type, payload }) {
  switch (type) {
    case STORIES_SUCCESS:
      return { groups: payload };
    case STORY_VIEWED:
      return {
        groups: state.groups.map((group) => {
          const stories = group.stories.map((s) => (s._id === payload ? { ...s, viewed: true } : s));
          return { ...group, stories, hasUnseen: !group.isMine && stories.some((s) => !s.viewed) };
        }),
      };
    case LOGOUT:
      return initialState;
    default:
      return state;
  }
}
