import React from "react";
import { createRoot } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { Provider } from "react-redux";
import VoicePlayer from "../components/Chat/VoicePlayer";
import { ChannelNotesTasks } from "../components/Chat/ChannelNotesTasks";

jest.mock("../api", () => ({
  __esModule: true,
  default: {
    put: jest.fn(() =>
      Promise.resolve({ data: { _id: "m1", transcript: "Updated voice note", notes: "Saved note", tasks: [] } }),
    ),
    post: jest.fn(() =>
      Promise.resolve({ data: { _id: "c1", notes: "", tasks: [{ _id: "t1", text: "Ship release", done: false }] } }),
    ),
    delete: jest.fn(() => Promise.resolve({ data: { _id: "c1", notes: "", tasks: [] } })),
  },
  API_URL: "http://localhost:8080/api",
}));

const mount = (element) => {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  // eslint-disable-next-line testing-library/no-unnecessary-act
  act(() => root.render(element));
  return {
    container,
    unmount: () => {
      act(() => root.unmount());
      container.remove();
    },
  };
};

const mockStore = {
  getState: () => ({}),
  subscribe: () => () => {},
  dispatch: jest.fn(),
};

describe("VoicePlayer transcript & ChannelNotesTasks", () => {
  test("toggles and renders voice message transcript", () => {
    const { container, unmount } = mount(
      <Provider store={mockStore}>
        <VoicePlayer src="http://localhost:8080/uploads/a.webm" seed="m1" messageId="m1" transcript="Initial text" />
      </Provider>,
    );
    const toggleBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent.includes("Transcript"),
    );
    expect(toggleBtn).toBeTruthy();
    act(() => toggleBtn.click());
    expect(container.textContent).toContain("Initial text");
    unmount();
  });

  test("renders shared notes and checklist items", () => {
    const conversation = {
      _id: "c1",
      notes: "Sprint agenda",
      tasks: [{ _id: "t0", text: "Existing item", done: true }],
    };
    const { container, unmount } = mount(
      <Provider store={mockStore}>
        <ChannelNotesTasks conversation={conversation} />
      </Provider>,
    );
    const textarea = container.querySelector('textarea[aria-label="Shared notes"]');
    expect(textarea.value).toBe("Sprint agenda");
    expect(container.textContent).toContain("Existing item");
    unmount();
  });
});
