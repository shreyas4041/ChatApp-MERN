import React, { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { AtSign, BellRing, MessageSquareText, Trash2 } from "lucide-react";
import { cancelReminder, fetchActivity, fetchReminders, goToMessage } from "../redux/actions/threadActions";
import { snippetOf } from "../utils/chat";
import PageCard, { PageBody, PageHeader } from "../components/ui/PageCard";
import { Avatar, EmptyState, IconButton, Spinner, Tabs } from "../components/ui";

const when = (date) => new Date(date).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });

const MessageRow = ({ message, conversationName, extra, onOpen }) => (
  <li>
    <button type="button" onClick={onOpen} className="flex w-full items-start gap-3 rounded-2xl p-3 text-left hover:bg-elevated">
      <Avatar src={message.sender?.avatar} name={message.botName || message.sender?.username} size={40} />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className="truncate text-sm font-semibold text-ink">{message.botName || message.sender?.username}</span>
          {conversationName && <span className="truncate text-xs text-muted">in {conversationName}</span>}
        </span>
        <span className="mt-0.5 line-clamp-2 break-words text-sm text-muted">{snippetOf(message)}</span>
        {extra && <span className="mt-1 block text-xs font-semibold text-accent">{extra}</span>}
      </span>
      <span className="shrink-0 text-[11px] text-faint">{when(message.timestamp)}</span>
    </button>
  </li>
);

const ActivityPage = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { activity, reminders } = useSelector((state) => state.thread);
  const conversations = useSelector((state) => state.chat.conversations);
  const [tab, setTab] = useState("mentions");

  useEffect(() => {
    dispatch(fetchActivity());
    dispatch(fetchReminders());
  }, [dispatch]);

  const nameOf = (conversation) => {
    const id = conversation?._id || conversation;
    const known = conversations.find((c) => c._id === id) || conversation;
    if (!known?.name) return "";
    return known.isChannel ? `#${known.name}` : known.name;
  };

  const open = (message) => dispatch(goToMessage(message, navigate));
  const messages = tab === "mentions" ? activity.mentions : activity.threads;

  return (
    <PageCard>
      <PageBody>
        <PageHeader title="Mentions & threads" subtitle="Messages that need you, and your reminders." />
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "mentions", label: "Mentions", icon: <AtSign size={15} /> },
            { value: "threads", label: "Threads", icon: <MessageSquareText size={15} /> },
            { value: "reminders", label: "Reminders", icon: <BellRing size={15} /> },
          ]}
        />
        <div className="mt-4">
          {tab === "reminders" ? (
            reminders.length ? (
              <ul className="space-y-1">
                {reminders.map((reminder) => (
                  <li key={reminder._id} className="flex items-center gap-3 rounded-2xl p-3 hover:bg-elevated">
                    <BellRing size={18} className="shrink-0 text-accent" />
                    <button
                      type="button"
                      className="min-w-0 flex-1 text-left"
                      onClick={() =>
                        open({
                          _id: reminder.message?._id,
                          conversation: reminder.conversation,
                          threadRoot: reminder.message?.threadRoot,
                        })
                      }
                    >
                      <span className="block truncate text-sm font-semibold text-ink">
                        {reminder.note || snippetOf(reminder.message) || "Reminder"}
                      </span>
                      <span className="block truncate text-xs text-muted">
                        {when(reminder.remindAt)}
                        {nameOf(reminder.conversation) && ` · ${nameOf(reminder.conversation)}`}
                      </span>
                    </button>
                    <IconButton size="sm" label="Cancel reminder" onClick={() => dispatch(cancelReminder(reminder._id))}>
                      <Trash2 size={16} />
                    </IconButton>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="No reminders">Use “Remind me” on a message, or type /remind.</EmptyState>
            )
          ) : activity.loading && !messages.length ? (
            <div className="flex justify-center py-10">
              <Spinner />
            </div>
          ) : messages.length ? (
            <ul className="space-y-1">
              {messages.map((message) => (
                <MessageRow
                  key={message._id}
                  message={message}
                  conversationName={nameOf(message.conversation)}
                  extra={tab === "threads" ? `${message.replyCount} ${message.replyCount === 1 ? "reply" : "replies"}` : null}
                  onOpen={() =>
                    // A thread row opens the thread itself.
                    open(tab === "threads" ? { ...message, threadRoot: message._id } : message)
                  }
                />
              ))}
            </ul>
          ) : (
            <EmptyState title={tab === "mentions" ? "No mentions yet" : "No threads yet"}>
              {tab === "mentions" ? "When someone writes @you, it shows here." : "Reply in a thread and follow it here."}
            </EmptyState>
          )}
        </div>
      </PageBody>
    </PageCard>
  );
};

export default ActivityPage;
