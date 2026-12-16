import fs from "fs";
import path from "path";
import React from "react";
import { createRoot } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { Provider } from "react-redux";
import { TRANSLATIONS } from "../i18n/translations";
import { translate } from "../i18n";
import { SHOW_ALL, WINDOW_SIZE, startsNewGroup, windowStart } from "../utils/messageWindow";
import { fitWithin, isCompressible } from "../utils/imageCompression";
import { searchParams, EMPTY_FILTERS, hasFilters } from "../utils/searchParams";
import { fromLocalInput, isOverdue, toLocalInput } from "../utils/tasks";
import { titleOf } from "../utils/chat";
import { kindOf } from "../utils/notifications";
import api from "../api";
import PollView from "../components/Chat/PollView";

jest.mock("../api", () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn() },
  API_URL: "http://localhost:8080/api",
}));

const messages = Array.from({ length: 200 }, (_, i) => ({ _id: `m${i}` }));

describe("long chats render a window", () => {
  test("shows the newest messages until the reader scrolls up", () => {
    expect(windowStart(messages, null)).toBe(200 - WINDOW_SIZE);
    expect(windowStart(messages.slice(0, 10), null)).toBe(0);
  });

  test("holds the top still while scrolled up, even as messages arrive", () => {
    const more = [...messages, { _id: "new" }];
    expect(windowStart(more, "m90")).toBe(90);
    expect(windowStart(more, SHOW_ALL)).toBe(0);
    // The anchor was deleted: fall back to the newest.
    expect(windowStart(more, "gone")).toBe(more.length - WINDOW_SIZE);
  });

  test("groups messages from one sender within five minutes", () => {
    const at = (minute, sender = "u1") => ({ sender: { _id: sender }, timestamp: new Date(2026, 0, 1, 10, minute) });
    expect(startsNewGroup(at(1), at(0))).toBe(false);
    expect(startsNewGroup(at(9), at(0))).toBe(true);
    expect(startsNewGroup(at(1, "u2"), at(0))).toBe(true);
    expect(startsNewGroup(at(0), null)).toBe(true);
  });
});

describe("image compression", () => {
  test("only touches large photos", () => {
    expect(isCompressible({ type: "image/jpeg", size: 2_000_000 })).toBe(true);
    expect(isCompressible({ type: "image/jpeg", size: 20_000 })).toBe(false);
    expect(isCompressible({ type: "image/gif", size: 2_000_000 })).toBe(false);
    expect(isCompressible({ type: "application/pdf", size: 2_000_000 })).toBe(false);
  });

  test("scales the long side down and never up", () => {
    expect(fitWithin(4000, 3000)).toEqual({ width: 1920, height: 1440 });
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  });
});

describe("search, tasks and saved messages helpers", () => {
  test("sends only the filters that are set", () => {
    expect(searchParams(" hi ", EMPTY_FILTERS)).toEqual({ q: "hi" });
    const params = searchParams("", { ...EMPTY_FILTERS, type: "image", from: "2026-01-05" }, "2026-02-01");
    expect(params.type).toBe("image");
    expect(new Date(params.from).getDate()).toBe(5);
    expect(params.before).toBe("2026-02-01");
    expect(hasFilters(EMPTY_FILTERS)).toBe(false);
  });

  test("round-trips a due date and spots overdue tasks", () => {
    expect(toLocalInput(fromLocalInput("2026-03-04T09:30"))).toBe("2026-03-04T09:30");
    expect(fromLocalInput("")).toBe(null);
    expect(isOverdue({ done: false, dueAt: "2000-01-01" })).toBe(true);
    expect(isOverdue({ done: true, dueAt: "2000-01-01" })).toBe(false);
  });

  test("names the self chat and task alerts", () => {
    expect(titleOf({ isSaved: true, members: [] }, "me")).toBe("Saved Messages");
    expect(kindOf("taskDue")).toBe("task");
  });
});

describe("translations", () => {
  test("every English string has a Hindi and Gujarati version", () => {
    const keys = Object.keys(TRANSLATIONS.en);
    expect(keys.filter((key) => !TRANSLATIONS.hi[key])).toEqual([]);
    expect(keys.filter((key) => !TRANSLATIONS.gu[key])).toEqual([]);
  });

  test("every key used in the code exists", () => {
    const missing = [];
    const walk = (dir) =>
      fs.readdirSync(dir, { withFileTypes: true }).forEach((entry) => {
        const file = path.join(dir, entry.name);
        if (entry.isDirectory()) return entry.name === "__tests__" ? null : walk(file);
        if (!file.endsWith(".js")) return null;
        const source = fs.readFileSync(file, "utf8");
        // t("area.key") calls, plus "area.key" values handed to t() later.
        const used = source.matchAll(
          /\bt\(\s*"([a-z]+\.[A-Za-z0-9]+)"|"((?:chat|side|tasks|poll|search|notify|msg|compose|activity|calls|call|meet|room)\.[A-Za-z0-9]+)"/g,
        );
        for (const [, direct, indirect] of used) {
          const key = direct || indirect;
          if (!(key in TRANSLATIONS.en)) missing.push(`${entry.name}: ${key}`);
        }
        return null;
      });
    walk(path.join(__dirname, ".."));
    expect(missing).toEqual([]);
  });

  test("fills placeholders", () => {
    expect(translate("en", "chat.newCount", { count: 3 })).toBe("3 new");
    expect(translate("hi", "chat.newCount", { count: 3 })).toContain("3");
    expect(translate("en", "no.such.key", "Fallback")).toBe("Fallback");
  });
});

describe("anonymous poll", () => {
  test("shows counts and marks only my own choice", async () => {
    // Set here: the test runner resets mocks before each test.
    api.get.mockResolvedValue({ data: { myVotes: ["a"] } });
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    const store = {
      getState: () => ({ auth: { user: { _id: "me" } } }),
      subscribe: () => () => {},
      dispatch: jest.fn((a) => (typeof a === "function" ? a(jest.fn(), () => ({})) : a)),
    };
    const message = {
      _id: "p1",
      poll: {
        question: "Lunch?",
        anonymous: true,
        options: [
          { _id: "a", text: "Pizza", votes: [], voteCount: 3 },
          { _id: "b", text: "Salad", votes: [], voteCount: 1 },
        ],
      },
    };
    // eslint-disable-next-line testing-library/no-unnecessary-act
    await act(async () => {
      root.render(
        <Provider store={store}>
          <PollView message={message} />
        </Provider>,
      );
    });
    const [pizza, salad] = container.querySelectorAll("button[aria-pressed]");
    expect(pizza.textContent).toContain("3 (75%)");
    expect(pizza.getAttribute("aria-pressed")).toBe("true");
    expect(salad.getAttribute("aria-pressed")).toBe("false");
    expect(container.textContent).toContain("4 votes · Anonymous");
    act(() => root.unmount());
    container.remove();
  });
});
