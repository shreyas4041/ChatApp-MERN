import React from "react";
import { createRoot } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { I18nProvider, useTranslation } from "../i18n";
import { loadLocalDraft, saveLocalDraft } from "../utils/drafts";
import chatReducer from "../redux/reducers/chatReducer";
import callReducer from "../redux/reducers/callReducer";
import {
  ACCEPT_WAITING_CALL,
  CALL_HOLD_STATE,
  CALL_WAITING_RECEIVED,
  CLEAR_HELD_CALL,
  INITIATE_CALL,
  MARK_CONVERSATION_AS_READ_SUCCESS,
  PROMOTE_HELD_CALL,
  RECEIVE_MESSAGE,
  SWAP_HELD_CALL,
  UPDATE_CONVERSATION_SUCCESS,
} from "../redux/types";
import { Provider } from "react-redux";
import PollModal from "../components/Chat/PollModal";
import VoicePlayer from "../components/Chat/VoicePlayer";
import ReadReceiptsModal from "../components/Chat/ReadReceiptsModal";
import CallModal from "../components/Call/CallModal";
import { DELETE_MESSAGE_SUCCESS } from "../redux/types";

global.IS_REACT_ACT_ENVIRONMENT = true;

const mount = (node) => {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  // eslint-disable-next-line testing-library/no-unnecessary-act
  act(() => {
    root.render(node);
  });
  return {
    container,
    unmount: () => {
      act(() => root.unmount());
      container.remove();
    },
  };
};

const LangTestProbe = () => {
  const { lang, setLang, t } = useTranslation();
  return (
    <div>
      <span data-testid="lang">{lang}</span>
      <span data-testid="label">{t("nav.chats")}</span>
      <button type="button" onClick={() => setLang("hi")}>hi</button>
      <button type="button" onClick={() => setLang("gu")}>gu</button>
    </div>
  );
};

test("i18n switches between English, Hindi, and Gujarati", () => {
  localStorage.clear();
  const { container, unmount } = mount(
    <I18nProvider>
      <LangTestProbe />
    </I18nProvider>,
  );

  const label = () => container.querySelector('[data-testid="label"]').textContent;
  expect(label()).toBe("Chats");

  const buttons = container.querySelectorAll("button");
  act(() => {
    buttons[0].click();
  });
  expect(label()).toBe("चैट");

  act(() => {
    buttons[1].click();
  });
  expect(label()).toBe("ચેટ્સ");
  unmount();
});

test("drafts utility persists and clears per-conversation drafts", () => {
  localStorage.clear();
  saveLocalDraft("u1", "c1", "Hello draft", {
    _id: "m1",
    content: "Orig",
    sender: { _id: "u2", username: "bob" },
  });
  const loaded = loadLocalDraft("u1", "c1");
  expect(loaded.text).toBe("Hello draft");
  expect(loaded.replyTo._id).toBe("m1");

  saveLocalDraft("u1", "c1", "", null);
  expect(loadLocalDraft("u1", "c1").text).toBe("");
});

test("chatReducer updates muted conversation, read receipts, and new messages", () => {
  const initial = {
    conversations: [
      { _id: "c1", isMuted: false, isArchived: false, category: "personal", updatedAt: "2026-01-01" },
    ],
    activeConversation: { _id: "c1", members: [] },
    messages: [{ _id: "m1", readBy: ["u1"], readReceipts: [] }],
    unreadCounts: {},
    listFilter: { category: null, archived: false },
    typingUsers: {},
    sharedMedia: {},
  };

  const mutedState = chatReducer(initial, {
    type: UPDATE_CONVERSATION_SUCCESS,
    payload: { _id: "c1", isMuted: true },
  });
  expect(mutedState.conversations[0].isMuted).toBe(true);

  const readState = chatReducer(mutedState, {
    type: MARK_CONVERSATION_AS_READ_SUCCESS,
    payload: { conversationId: "c1", userId: "u2", readAt: "2026-01-01T10:00:00Z" },
  });
  expect(readState.messages[0].readBy).toContain("u2");
  expect(readState.messages[0].readReceipts.length).toBe(1);

  const msgState = chatReducer(readState, {
    type: RECEIVE_MESSAGE,
    payload: {
      _id: "m2",
      conversation: { _id: "c1" },
      sender: { _id: "u2" },
      content: "Hi",
      timestamp: "2026-01-01T11:00:00Z",
    },
    meta: { currentUserId: "u1" },
  });
  expect(msgState.messages.length).toBe(2);
});

test("PollModal renders question and options", () => {
  const { unmount } = mount(
    <PollModal open onClose={() => {}} onSubmit={() => Promise.resolve()} />,
  );
  expect(document.body.textContent).toContain("Create poll");
  expect(document.body.querySelector('input[placeholder="Ask something..."]')).not.toBeNull();
  expect(document.body.querySelector('input[placeholder="Option 1"]')).not.toBeNull();
  expect(document.body.querySelector('input[placeholder="Option 2"]')).not.toBeNull();
  unmount();
});

test("callReducer supports hold, call waiting, swap, and promotion", () => {
  const me = { _id: "u1", username: "alice" };
  const bob = { _id: "u2", username: "bob" };
  const carol = { _id: "u3", username: "carol" };

  let state = callReducer(undefined, {
    type: INITIATE_CALL,
    payload: { caller: me, callee: bob, callType: "audio" },
  });
  state = { ...state, isMakingCall: false, isCallInProgress: true };

  // Local & peer hold flags
  state = callReducer(state, {
    type: CALL_HOLD_STATE,
    payload: { side: "local", onHold: true },
  });
  expect(state.onHold).toBe(true);
  state = callReducer(state, {
    type: CALL_HOLD_STATE,
    payload: { side: "peer", onHold: true },
  });
  expect(state.peerOnHold).toBe(true);

  // Call waiting arrives and gets accepted (parks Bob in heldCall)
  state = callReducer(state, {
    type: CALL_WAITING_RECEIVED,
    payload: { callId: "w1", from: carol, callType: "video", signal: { type: "offer" } },
  });
  expect(state.waitingCall.from._id).toBe("u3");

  state = callReducer(state, {
    type: ACCEPT_WAITING_CALL,
    payload: { me },
  });
  expect(state.caller._id).toBe("u3");
  expect(state.heldCall.callee._id).toBe("u2");
  expect(state.waitingCall).toBeNull();

  // Swap puts Carol on hold and brings Bob back active
  state = callReducer(state, { type: SWAP_HELD_CALL });
  expect(state.callee._id).toBe("u2");
  expect(state.heldCall.caller._id).toBe("u3");

  // Promote restores held call when active ends
  state = callReducer(state, { type: PROMOTE_HELD_CALL });
  expect(state.caller._id).toBe("u3");
  expect(state.heldCall).toBeNull();

  // Clear held call if already null is a safe no-op
  state = callReducer(state, { type: CLEAR_HELD_CALL });
  expect(state.heldCall).toBeNull();
});

test("VoicePlayer cycles playback speed 1x -> 1.5x -> 2x -> 1x", () => {
  const { container, unmount } = mount(<VoicePlayer src="/dummy.webm" seed="msg-1" own={false} />);
  const speedBtn = container.querySelector('button[aria-label="Playback speed"]');
  expect(speedBtn.textContent).toBe("1x");
  act(() => {
    speedBtn.click();
  });
  expect(speedBtn.textContent).toBe("1.5x");
  act(() => {
    speedBtn.click();
  });
  expect(speedBtn.textContent).toBe("2x");
  act(() => {
    speedBtn.click();
  });
  expect(speedBtn.textContent).toBe("1x");
  unmount();
});

test("chatReducer syncs nextLastMessage on delete and restores hidden conversation on new message", () => {
  const conv = { _id: "c9", isArchived: false, category: "personal", lastMessage: { _id: "m2" } };
  let state = chatReducer(
    {
      conversations: [conv],
      activeConversation: conv,
      messages: [{ _id: "m1" }, { _id: "m2" }],
      unreadCounts: { c9: 2 },
      listFilter: { category: null, archived: false },
    },
    {
      type: DELETE_MESSAGE_SUCCESS,
      payload: { messageId: "m2", nextLastMessage: { _id: "m1", content: "Prev" } },
    },
  );
  expect(state.messages).toHaveLength(1);
  expect(state.conversations[0].lastMessage._id).toBe("m1");

  // Self-tab unread sync clears badge cleanly
  state = chatReducer(state, {
    type: MARK_CONVERSATION_AS_READ_SUCCESS,
    payload: { conversationId: "c9" },
  });
  expect(state.unreadCounts.c9).toBe(0);

  // Hidden conversation reappears immediately when RECEIVE_MESSAGE arrives
  const restored = chatReducer(
    {
      conversations: [],
      activeConversation: null,
      messages: [],
      unreadCounts: {},
      listFilter: { category: null, archived: false },
    },
    {
      type: RECEIVE_MESSAGE,
      payload: {
        _id: "m3",
        sender: { _id: "u2" },
        conversation: { _id: "c_hidden", isArchived: false, category: "personal" },
        timestamp: "2026-12-07T10:00:00.000Z",
      },
      meta: { currentUserId: "u1" },
    },
  );
  expect(restored.conversations).toHaveLength(1);
  expect(restored.conversations[0]._id).toBe("c_hidden");
});

test("ReadReceiptsModal renders Sent and Read by timestamps", () => {
  const members = [
    { _id: "u1", username: "alice" },
    { _id: "u2", username: "bob" },
  ];
  const msg = {
    sender: "u1",
    timestamp: "2026-12-07T10:00:00.000Z",
    readBy: ["u2"],
    readReceipts: [{ user: "u2", readAt: "2026-12-07T10:05:00.000Z" }],
  };
  const { unmount } = mount(
    <ReadReceiptsModal open onClose={() => {}} message={msg} members={members} />,
  );
  expect(document.body.textContent).toContain("Sent");
  expect(document.body.textContent).toContain("Read by (1)");
  expect(document.body.textContent).toContain("@bob");
  unmount();
});

test("CallModal mounts safely outside Router context", () => {
  const snapshot = {
    call: callReducer(undefined, {}),
    auth: { user: { _id: "u1", username: "alice" } },
    users: { friends: [], users: [] },
  };
  const mockStore = {
    getState: () => snapshot,
    subscribe: () => () => {},
    dispatch: () => {},
  };
  const { unmount } = mount(
    <Provider store={mockStore}>
      <CallModal />
    </Provider>,
  );
  unmount();
});
