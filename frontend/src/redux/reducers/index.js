import { combineReducers } from "redux";
import authReducer from "./authReducer";
import userReducer from "./userReducer";
import chatReducer from "./chatReducer";
import themeReducer from "./themeReducer";
import callReducer from "./callReducer";
import notificationReducer from "./notificationReducer";
import sessionReducer from "./sessionReducer";
import callHistoryReducer from "./callHistoryReducer";
import meetingReducer from "./meetingReducer";

export default combineReducers({
  auth: authReducer,
  users: userReducer,
  chat: chatReducer,
  theme: themeReducer,
  call: callReducer,
  notifications: notificationReducer,
  sessions: sessionReducer,
  callHistory: callHistoryReducer,
  meetings: meetingReducer,
});
