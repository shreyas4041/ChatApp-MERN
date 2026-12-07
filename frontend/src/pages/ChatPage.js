import React, { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { MessagesSquare } from "lucide-react";
import ConversationList from "../components/Chat/ConversationList";
import ChatWindow from "../components/Chat/ChatWindow";
import ConversationInfoPanel from "../components/Chat/ConversationInfoPanel";
import CreateGroupModal from "../components/Chat/CreateGroupModal";
import ThreadPanel from "../components/Chat/ThreadPanel";
import ErrorBoundary from "../components/ErrorBoundary";
import { Drawer } from "../components/ui";
import { useBreakpoints } from "../hooks/useMediaQuery";
import { closeThread } from "../redux/actions/threadActions";
import {
  fetchConversations,
  setActiveConversation,
} from "../redux/actions/chatActions";
import { fetchFriends, fetchPendingRequests } from "../redux/actions/friendRequestActions";
import { blockUser, unblockUser } from "../redux/actions/userActions";
import { joinConversationSocket } from "../services/socketService";
import { CLEAR_ACTIVE_CONVERSATION } from "../redux/types";
import { APP_NAME } from "../config/appConfig";

/**
 * Responsive chat layout
 *  - phone / portrait tablet (< md): ONE pane at a time. The list, and when a
 *    chat is opened the chat takes the whole screen with a back button.
 *  - tablet landscape / laptop (>= md): list + chat side by side.
 *  - desktop (>= lg): the info panel docks as a third column; below that it
 *    opens as a slide-over drawer.
 */
const ChatPage = () => {
  const dispatch = useDispatch();
  const { isSplit, isWide } = useBreakpoints();

  const { conversations, activeConversation } = useSelector((s) => s.chat);
  const { user: currentUser, isAuthenticated } = useSelector((s) => s.auth);
  const { friends, blockedUsers } = useSelector((s) => s.users);
  const threadOpen = useSelector((s) => Boolean(s.thread.rootId));

  const [isCreateGroupOpen, setCreateGroupOpen] = useState(false);
  // Wide screens show the info column by default; smaller ones open a drawer.
  const [infoDocked, setInfoDocked] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (isAuthenticated) {
      dispatch(fetchConversations());
      dispatch(fetchFriends());
      dispatch(fetchPendingRequests());
    }
  }, [dispatch, isAuthenticated]);

  // Close the slide-over whenever another conversation is opened.
  useEffect(() => {
    setDrawerOpen(false);
  }, [activeConversation?._id]);

  const toggleInfo = () => {
    // The thread and the info panel share the right-hand column.
    if (threadOpen) dispatch(closeThread());
    if (isWide) setInfoDocked((v) => threadOpen || !v);
    else setDrawerOpen((v) => !v);
  };
  const closeInfo = () => (isWide ? setInfoDocked(false) : setDrawerOpen(false));

  const handleSelect = (conversation) => {
    if (activeConversation?._id !== conversation._id) {
      dispatch(setActiveConversation(conversation));
      joinConversationSocket(conversation._id);
    }
  };

  const handleBack = () => dispatch({ type: CLEAR_ACTIVE_CONVERSATION });

  const otherMember =
    activeConversation && !activeConversation.isGroupChat
      ? activeConversation.members?.find((m) => m._id !== currentUser?._id)
      : null;
  const isOtherBlocked = Boolean(otherMember && blockedUsers?.includes(otherMember._id));

  const handleBlockToggle = () => {
    if (!otherMember) return;
    dispatch(isOtherBlocked ? unblockUser(otherMember._id) : blockUser(otherMember._id));
  };

  const showList = isSplit || !activeConversation;
  const showChat = isSplit || Boolean(activeConversation);

  const infoPanel = activeConversation && (
    <ErrorBoundary>
      <ConversationInfoPanel
        conversation={activeConversation}
        currentUser={currentUser}
        onClose={closeInfo}
        onBlockUser={handleBlockToggle}
        isBlocked={isOtherBlocked}
      />
    </ErrorBoundary>
  );

  return (
    <div className="flex min-h-0 min-w-0 flex-1 gap-1.5">
      {showList && (
        <div
          className={
            isSplit
              ? "min-h-0 w-[300px] shrink-0 overflow-hidden rounded-[22px] bg-surface xl:w-[330px]"
              : "min-h-0 w-full bg-surface"
          }
        >
          <ConversationList
            conversations={conversations}
            onConversationSelect={handleSelect}
            currentUser={currentUser}
            activeConversationId={activeConversation?._id}
            onOpenCreateGroupModal={() => setCreateGroupOpen(true)}
          />
        </div>
      )}

      {showChat && (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-canvas md:rounded-[22px]">
          {activeConversation ? (
            <ChatWindow
              onToggleUserInfo={toggleInfo}
              onBack={isSplit ? undefined : handleBack}
            />
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
              <span className="mb-6 grid h-24 w-24 place-items-center rounded-[28px] bg-elevated text-accent">
                <MessagesSquare size={44} strokeWidth={1.6} />
              </span>
              <h2 className="mb-2 text-2xl font-semibold tracking-tight text-ink">
                Welcome to {APP_NAME}
              </h2>
              <p className="max-w-sm text-sm text-muted">
                Pick a chat on the left, or find a friend in People to start talking.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Info column: docked on wide screens, slide-over elsewhere */}
      {isWide && threadOpen && activeConversation && (
        <aside className="min-h-0 w-[320px] shrink-0 animate-slide-in-right xl:w-[380px]">
          <ErrorBoundary>
            <ThreadPanel />
          </ErrorBoundary>
        </aside>
      )}
      {!isWide && (
        <Drawer
          open={threadOpen && Boolean(activeConversation)}
          onClose={() => dispatch(closeThread())}
          label="Thread"
        >
          <div className="h-full bg-canvas p-1.5">
            <ErrorBoundary>
              <ThreadPanel />
            </ErrorBoundary>
          </div>
        </Drawer>
      )}
      {isWide && !threadOpen && infoDocked && activeConversation && (
        <aside className="min-h-0 w-[260px] shrink-0 animate-slide-in-right xl:w-[300px]">
          {infoPanel}
        </aside>
      )}
      {!isWide && (
        <Drawer
          open={drawerOpen && Boolean(activeConversation)}
          onClose={() => setDrawerOpen(false)}
          label="Conversation info"
        >
          <div className="h-full bg-canvas p-1.5">{infoPanel}</div>
        </Drawer>
      )}

      <CreateGroupModal
        open={isCreateGroupOpen}
        onClose={() => setCreateGroupOpen(false)}
        friends={friends}
        currentUser={currentUser}
      />
    </div>
  );
};

export default ChatPage;
