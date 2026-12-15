import React from "react";
import { createRoot } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { parsePoll, parseReminder, parseSlashCommand } from "../utils/slashCommands";
import { renderRichText } from "../utils/richText";
import { mentionCandidatesFor, mentionQueryAt } from "../utils/mentions";
import { nextConversationId } from "../utils/navigation";
import { compareSamples, isWeak, readStats } from "../utils/networkQuality";
import { attendanceCsv, formatDuration } from "../utils/attendance";
import { isInDnd, titleOf } from "../utils/chat";
import chatReducer from "../redux/reducers/chatReducer";
import threadReducer from "../redux/reducers/threadReducer";
import workspaceReducer from "../redux/reducers/workspaceReducer";
import * as types from "../redux/types";
import notificationReducer from "../redux/reducers/notificationReducer";
import { readableContent } from "../utils/notifications";

const mount = (element) => {
  const container = document.createElement("div");
  // eslint-disable-next-line testing-library/no-unnecessary-act
  act(() => createRoot(container).render(element));
  return container;
};

beforeAll(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
});

describe("slash commands", () => {
  const now = new Date(2026, 0, 5, 10, 0, 0);

  test("only known commands are commands", () => {
    expect(parseSlashCommand("/poll a|b|c")).toEqual({ name: "poll", args: "a|b|c" });
    expect(parseSlashCommand("/usr/local/bin")).toBeNull();
    expect(parseSlashCommand("hello /poll")).toBeNull();
  });

  test("reads reminder times", () => {
    expect(parseReminder("in 10m stand up", now)).toEqual({ when: new Date(now.getTime() + 600000), note: "stand up" });
    expect(parseReminder("me to call Asha in 1h30m", now).when).toEqual(new Date(now.getTime() + 5400000));
    expect(parseReminder("09:00 standup", now).when).toEqual(new Date(2026, 0, 6, 9, 0));
    expect(parseReminder("tomorrow review", now).when).toEqual(new Date(2026, 0, 6, 9, 0));
    expect(parseReminder("sometime", now)).toBeNull();
    expect(parseReminder("in 10m", now)).toBeNull();
  });

  test("reads polls", () => {
    expect(parsePoll("Lunch? | Pizza | Salad")).toEqual({ question: "Lunch?", options: ["Pizza", "Salad"] });
    expect(parsePoll('"Day?" "Mon" "Tue"').options).toEqual(["Mon", "Tue"]);
    expect(parsePoll("only a question")).toBeNull();
  });
});

describe("message text", () => {
  test("formats bold, code and mentions without ever creating HTML", () => {
    const view = mount(
      <p>{renderRichText("**bold** `a*b` @asha <img src=x onerror=alert(1)> https://example.com")}</p>,
    );
    expect(view.querySelector("strong").textContent).toBe("bold");
    expect(view.querySelector("code").textContent).toBe("a*b");
    expect(view.querySelector("span").textContent).toBe("@asha");
    expect(view.querySelector("img")).toBeNull();
    expect(view.querySelector("a").getAttribute("rel")).toContain("noopener");
  });

  test("leaves snake_case alone", () => {
    const view = mount(<p>{renderRichText("my_file_name 2*3*4")}</p>);
    expect(view.querySelector("em")).toBeNull();
    expect(view.textContent).toBe("my_file_name 2*3*4");
  });
});

describe("mentions and navigation", () => {
  const conversation = {
    isGroupChat: true,
    workspace: "w1",
    members: [{ _id: "me", username: "me" }, { _id: "2", username: "harsh" }],
  };
  const workspaces = [{ _id: "w1", userGroups: [{ handle: "hackers", members: ["2"] }] }];

  test("suggests people, user groups and @here", () => {
    expect(mentionQueryAt("hi @ha")).toBe("ha");
    expect(mentionQueryAt("mail@ha")).toBeNull();
    const names = mentionCandidatesFor("h", conversation, workspaces, "me").map((c) => c.username);
    expect(names).toEqual(["harsh", "hackers", "here"]);
  });

  test("steps through chats and can skip read ones", () => {
    const list = [{ _id: "a" }, { _id: "b" }, { _id: "c" }];
    expect(nextConversationId(list, "c", 1)).toBe("a");
    expect(nextConversationId(list, null, -1)).toBe("c");
    expect(nextConversationId(list, "a", 1, { c: 2 })).toBe("c");
    expect(nextConversationId(list, "a", 1, {})).toBeNull();
  });
});

describe("small helpers", () => {
  test("do-not-disturb hours wrap past midnight", () => {
    const user = { privacy: { dnd: { enabled: true, start: "22:00", end: "07:00" } } };
    expect(isInDnd(user, new Date(2026, 0, 1, 23, 0))).toBe(true);
    expect(isInDnd(user, new Date(2026, 0, 1, 12, 0))).toBe(false);
    expect(titleOf({ isChannel: true, name: "general" })).toBe("#general");
  });

  test("detects a weak connection from WebRTC stats", () => {
    const report = (lost, received) =>
      new Map([
        ["i", { id: "i", type: "inbound-rtp", packetsLost: lost, packetsReceived: received, jitter: 0.01 }],
        ["p", { id: "p", type: "candidate-pair", state: "succeeded", currentRoundTripTime: 0.05 }],
      ]);
    const good = compareSamples(readStats(report(0, 100)), readStats(report(0, 300)), 4);
    const bad = compareSamples(readStats(report(0, 100)), readStats(report(50, 250)), 4);
    expect(isWeak(good)).toBe(false);
    expect(isWeak(bad)).toBe(true);
  });

  test("attendance CSV cannot run spreadsheet formulas", () => {
    const csv = attendanceCsv([{ username: "=HYPERLINK(1)", totalSeconds: 120, sessions: [] }]);
    expect(csv).toContain(`"'=HYPERLINK(1)"`);
    expect(formatDuration(3900)).toBe("1h 5m");
  });
});

describe("new state", () => {
  test("keeps failed messages until they are discarded", () => {
    let state = chatReducer(undefined, { type: "@@init" });
    state = chatReducer(state, { type: types.OUTBOX_ADD, payload: { clientId: "1", status: "sending" } });
    state = chatReducer(state, { type: types.OUTBOX_UPDATE, payload: { clientId: "1", status: "failed" } });
    expect(state.outbox).toEqual([{ clientId: "1", status: "failed" }]);
    expect(chatReducer(state, { type: types.OUTBOX_REMOVE, payload: "1" }).outbox).toEqual([]);
  });

  test("adds a thread reply once, only to the open thread", () => {
    let state = threadReducer(undefined, { type: types.OPEN_THREAD, payload: { rootId: "r", conversationId: "c" } });
    state = threadReducer(state, { type: types.THREAD_LOADED, payload: { root: { _id: "r" }, replies: [] } });
    const action = { type: types.THREAD_REPLY_RECEIVED, payload: { rootId: "r", replyCount: 1, reply: { _id: "x" } } };
    state = threadReducer(threadReducer(state, action), action);
    expect(state.replies).toHaveLength(1);
    expect(state.root.replyCount).toBe(1);
  });

  test("selects a newly created workspace and falls back to Home when removed", () => {
    let state = workspaceReducer(undefined, { type: types.WORKSPACE_SAVED, payload: { _id: "w", name: "Team" } });
    expect(state.activeId).toBe("w");
    state = workspaceReducer(state, { type: types.WORKSPACE_REMOVED, payload: "w" });
    expect(state.activeId).toBeNull();
  });
});

describe("alerts", () => {
  test("meeting invite times are shown in local time", () => {
    const text = readableContent('ann invited you to "Demo" on Thu, 10 Dec 2026 15:51:21 UTC.');
    expect(text).not.toContain("UTC");
    expect(text).toContain("2026");
    expect(readableContent("ann sent you a friend request.")).toBe("ann sent you a friend request.");
  });

  test("removing or reading an alert keeps the badge count right", () => {
    const start = notificationReducer(undefined, {
      type: types.FETCH_NOTIFICATIONS_SUCCESS,
      payload: [
        { _id: "1", isRead: false },
        { _id: "2", isRead: false },
        { _id: "3", isRead: true },
      ],
    });
    const removed = notificationReducer(start, { type: types.REMOVE_NOTIFICATION, payload: { notificationId: "1" } });
    expect(removed.notifications).toHaveLength(2);
    expect(removed.unreadCount).toBe(1);
    // Read on another device.
    const read = notificationReducer(removed, { type: types.MARK_NOTIFICATIONS_AS_READ, payload: { notificationId: null } });
    expect(read.unreadCount).toBe(0);
  });
});
