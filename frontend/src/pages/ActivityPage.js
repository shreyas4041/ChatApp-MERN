import React, { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { AtSign, BellRing, Building2, CheckSquare, Hash, Lock, MessageSquareText, Trash2 } from "lucide-react";
import MyTasks from "../components/Tasks/MyTasks";
import { setActiveConversation } from "../redux/actions/chatActions";
import { cancelReminder, fetchActivity, fetchReminders, goToMessage } from "../redux/actions/threadActions";
import { snippetOf } from "../utils/chat";
import PageCard, { PageBody, PageHeader } from "../components/ui/PageCard";
import { Avatar, EmptyState, IconButton, Spinner, Tabs } from "../components/ui";
import { useTranslation } from "../i18n";

const when = (date) => new Date(date).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });

const MessageRow = ({ message, conversationName, extra, onOpen }) => {
  const { t } = useTranslation();
  return (
    <li>
      <button type="button" onClick={onOpen} className="flex w-full items-start gap-3 rounded-2xl p-3 text-left hover:bg-elevated">
        <Avatar src={message.sender?.avatar} name={message.botName || message.sender?.username} size={40} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className="truncate text-sm font-semibold text-ink">{message.botName || message.sender?.username}</span>
            {conversationName && <span className="truncate text-xs text-muted">{t("activity.inChat", { chat: conversationName })}</span>}
          </span>
          <span className="mt-0.5 line-clamp-2 break-words text-sm text-muted">{snippetOf(message)}</span>
          {extra && <span className="mt-1 block text-xs font-semibold text-accent">{extra}</span>}
        </span>
        <span className="shrink-0 text-[11px] text-faint">{when(message.timestamp)}</span>
      </button>
    </li>
  );
};

const ActivityPage = () => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { activity, reminders } = useSelector((state) => state.thread);
  const conversations = useSelector((state) => state.chat.conversations);
  const currentWorkspace = useSelector((state) => state.workspace?.active);
  const [tab, setTab] = useState("mentions");

  const workspaceChannels = (conversations || [])
    .filter((c) => c.isChannel && (!currentWorkspace?._id || c.workspace === currentWorkspace._id))
    .sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));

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
        <PageHeader title={t("activity.title")} subtitle={t("activity.subtitle")} />
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "mentions", label: t("activity.mentions"), icon: <AtSign size={15} className="hidden sm:block" /> },
            { value: "threads", label: t("activity.threads"), icon: <MessageSquareText size={15} className="hidden sm:block" /> },
            { value: "reminders", label: t("activity.reminders"), count: reminders.length || undefined, icon: <BellRing size={15} className="hidden sm:block" /> },
            { value: "tasks", label: t("activity.myTasks"), icon: <CheckSquare size={15} className="hidden sm:block" /> },
            { value: "workspace", label: "Workspace", count: workspaceChannels.length || undefined, icon: <Building2 size={15} className="hidden sm:block" /> },
          ]}
        />
        <div className="mt-4">
          {tab === "workspace" ? (
            workspaceChannels.length ? (
              <ul className="space-y-1.5">
                {workspaceChannels.map((ch) => (
                  <li key={ch._id}>
                    <button
                      type="button"
                      onClick={() => {
                        dispatch(setActiveConversation(ch));
                        navigate("/chat");
                      }}
                      className="flex w-full items-center gap-3 rounded-2xl p-3 text-left transition hover:bg-elevated"
                    >
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent">
                        {ch.visibility === "private" ? <Lock size={16} /> : <Hash size={16} />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-ink">
                          #{ch.name}
                        </span>
                        <span className="block truncate text-xs text-muted">
                          {ch.lastMessagePreview || ch.topic || "No recent activity"}
                        </span>
                      </span>
                      <span className="shrink-0 text-xs text-muted">
                        {ch.members?.length || 0} members
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState icon={Building2} title="No workspace activity yet">
                Channel updates and recent posts in your workspace appear here.
              </EmptyState>
            )
          ) : tab === "tasks" ? (
            <MyTasks />
          ) : tab === "reminders" ? (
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
                        {reminder.note || snippetOf(reminder.message) || t("activity.reminder")}
                      </span>
                      <span className="block truncate text-xs text-muted">
                        {when(reminder.remindAt)}
                        {nameOf(reminder.conversation) && ` · ${nameOf(reminder.conversation)}`}
                      </span>
                    </button>
                    <IconButton size="sm" label={t("activity.cancelReminder")} onClick={() => dispatch(cancelReminder(reminder._id))}>
                      <Trash2 size={16} />
                    </IconButton>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title={t("activity.noReminders")}>{t("activity.remindHint")}</EmptyState>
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
                  extra={
                    tab === "threads"
                      ? message.replyCount === 1
                        ? t("msg.oneReply")
                        : t("msg.replies", { count: message.replyCount })
                      : null
                  }
                  onOpen={() =>
                    // A thread row opens the thread itself.
                    open(tab === "threads" ? { ...message, threadRoot: message._id } : message)
                  }
                />
              ))}
            </ul>
          ) : (
            <EmptyState title={tab === "mentions" ? t("activity.noMentions") : t("activity.noThreads")}>
              {tab === "mentions" ? t("activity.mentionsHint") : t("activity.threadsHint")}
            </EmptyState>
          )}
        </div>
      </PageBody>
    </PageCard>
  );
};

export default ActivityPage;
