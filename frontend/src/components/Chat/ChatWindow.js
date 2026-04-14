import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
  useMemo,
} from "react";
import { useSelector, useDispatch } from "react-redux";
import { useTheme } from "@mui/material/styles";
import {
  Box,
  Typography,
  Avatar,
  IconButton,
  Menu,
  MenuItem,
  Chip,
  Button,
  Skeleton,
  Alert,
  Dialog,
} from "@mui/material";
import MessageItem from "./MessageItem";
import MessageInput from "./MessageInput";
import {
  clearConversationMessages,
  getOlderConversationMessages,
  sendMessageAction,
  uploadFileAction,
} from "../../redux/actions/chatActions";
import {
  getSocket,
  sendTypingSignalSocket,
} from "../../services/socketService";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import CallIcon from "@mui/icons-material/Call";
import VideocamIcon from "@mui/icons-material/Videocam";
import BlockIcon from "@mui/icons-material/Block";
import GroupInfoModal from "./GroupInfoModal";
import { initiateCallAction } from "../../redux/actions/callActions";
import { blockUser, unblockUser } from "../../redux/actions/userActions";
import { DELETE_MESSAGE_SUCCESS } from "../../redux/types";
import { toast } from "react-toastify";
import BlockedUsersList from "../BlockUserList/BlockedUsersList";
import getAvatarUrl from "../../utils/avatarUtils";

const DateSeparator = ({ date }) => {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";
  return (
    <Box display="flex" justifyContent="center" sx={{ my: 2.5 }}>
      <Chip
        label={date}
        size="small"
        sx={{
          backgroundColor: isDark
            ? "rgba(255,255,255,0.08)"
            : "rgba(0,0,0,0.04)",
          color: "#888888",
          fontSize: "0.625rem",
          fontWeight: 500,
          height: 24,
          borderRadius: "8px",
        }}
      />
    </Box>
  );
};

const MsgSkeleton = () => {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";
  return (
    <Box sx={{ display: "flex", mb: 2, px: 2 }}>
      <Skeleton
        variant="circular"
        width={32}
        height={32}
        sx={{
          mr: 1.5,
          bgcolor: isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.04)",
        }}
      />
      <Skeleton
        variant="rectangular"
        width="50%"
        height={48}
        sx={{
          borderRadius: "14px",
          bgcolor: isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.04)",
        }}
      />
    </Box>
  );
};

const ChatWindow = ({ onToggleUserInfo }) => {
  const dispatch = useDispatch();
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";
  const {
    activeConversation,
    messages,
    loadingMessages,
    typingUsers,
    loadingOlderMessages,
    hasMoreOlderMessages,
  } = useSelector((s) => s.chat);
  const { user: currentUser } = useSelector((s) => s.auth);
  const { users: allUsers, blockedUsers } = useSelector((s) => s.users);
  const { isCallInProgress, isReceivingCall, isMakingCall } = useSelector(
    (s) => s.call,
  );
  const messagesEndRef = useRef(null);
  const [anchorEl, setAnchorEl] = useState(null);
  const [isGroupInfoOpen, setGroupInfoOpen] = useState(false);
  const [isBlockedUsersOpen, setBlockedUsersOpen] = useState(false);
  const containerRef = useRef(null);
  const [initialScrollDone, setInitialScrollDone] = useState(false);

  const isBlocked = useMemo(() => {
    if (!activeConversation || activeConversation.isGroupChat) return false;
    const other = activeConversation.members.find(
      (m) => m._id !== currentUser._id,
    );
    return other && blockedUsers.includes(other._id);
  }, [activeConversation, currentUser._id, blockedUsers]);

  const filteredMsgs = useMemo(() => {
    if (!activeConversation || activeConversation.isGroupChat) return messages;
    const other = activeConversation.members.find(
      (m) => m._id !== currentUser._id,
    );
    if (other && blockedUsers.includes(other._id))
      return messages.filter((m) => m.sender._id === currentUser._id);
    return messages;
  }, [messages, activeConversation, currentUser._id, blockedUsers]);

  const grouped = useMemo(() => {
    if (!filteredMsgs || filteredMsgs.length === 0) return [];
    const groups = [];
    let currentGroup = null;

    filteredMsgs.forEach((msg, i) => {
      const msgDate = new Date(msg.timestamp).toDateString();
      const prevMsg = i > 0 ? filteredMsgs[i - 1] : null;

      const shouldStartNewGroup =
        !prevMsg ||
        prevMsg.sender._id !== msg.sender._id ||
        new Date(msg.timestamp) - new Date(prevMsg.timestamp) > 5 * 60 * 1000 ||
        new Date(msg.timestamp).toDateString() !==
          new Date(prevMsg.timestamp).toDateString();

      if (shouldStartNewGroup) {
        if (currentGroup && currentGroup.messages.length > 0) {
          groups.push(currentGroup);
        }
        currentGroup = {
          date: msgDate,
          showAvatar: true,
          showTimestamp: true,
          messages: [msg],
        };
      } else {
        currentGroup.messages.push(msg);
        msg.showAvatar = false;
        msg.showTimestamp = false;
      }

      if (i === filteredMsgs.length - 1 && currentGroup?.messages.length > 0) {
        groups.push(currentGroup);
      }
    });

    return groups;
  }, [filteredMsgs]);

  useEffect(() => {
    try {
      const s = getSocket();
      if (!s || !activeConversation) return;
      s.on("messageDeleted", (data) => {
        if (data.conversationId === activeConversation._id)
          dispatch({
            type: DELETE_MESSAGE_SUCCESS,
            payload: { messageId: data.messageId },
          });
      });
      return () => s.off("messageDeleted");
    } catch (e) {
      // Socket not initialized yet
    }
  }, [dispatch, activeConversation]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (!loadingOlderMessages && messages.length > 0) {
      const last = messages[messages.length - 1];
      if ((last && last.sender._id === currentUser._id) || !initialScrollDone) {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
        if (!initialScrollDone) setInitialScrollDone(true);
      }
    }
  }, [messages, loadingOlderMessages, currentUser._id, initialScrollDone]);

  useEffect(() => {
    setInitialScrollDone(false);
  }, [activeConversation]);

  const handleLoadOlder = useCallback(() => {
    if (
      !loadingOlderMessages &&
      hasMoreOlderMessages &&
      activeConversation &&
      messages.length > 0
    ) {
      const oldest = messages[0];
      if (oldest?.timestamp)
        dispatch(
          getOlderConversationMessages(
            activeConversation._id,
            oldest.timestamp,
          ),
        );
    }
  }, [
    dispatch,
    activeConversation,
    messages,
    loadingOlderMessages,
    hasMoreOlderMessages,
  ]);

  useEffect(() => {
    const c = containerRef.current;
    const fn = () => {
      if (
        c &&
        c.scrollTop < 50 &&
        !loadingOlderMessages &&
        hasMoreOlderMessages
      )
        handleLoadOlder();
    };
    if (c) c.addEventListener("scroll", fn);
    return () => {
      if (c) c.removeEventListener("scroll", fn);
    };
  }, [handleLoadOlder, loadingOlderMessages, hasMoreOlderMessages]);

  if (!activeConversation) return null;

  const handleClearChat = () => {
    handleMenuClose();
    dispatch(clearConversationMessages(activeConversation._id));
  };
  const handleBlockToggle = () => {
    handleMenuClose();
    if (!activeConversation.isGroupChat) {
      const o = activeConversation.members.find(
        (m) => m._id !== currentUser._id,
      );
      if (o)
        dispatch(
          blockedUsers.includes(o._id) ? unblockUser(o._id) : blockUser(o._id),
        );
    }
  };
  const handleSend = (content, type = "text", fileInfo = null) => {
    if (
      (content.trim() || type !== "text") &&
      currentUser &&
      activeConversation &&
      !isBlocked
    ) {
      dispatch(
        sendMessageAction({
          conversationId: activeConversation._id,
          content: content.trim(),
          type,
          ...(fileInfo && {
            fileUrl: fileInfo.fileUrl,
            fileName: fileInfo.fileName,
            fileSize: fileInfo.fileSize,
            mimeType: fileInfo.mimeType,
          }),
        }),
      );
    } else if (isBlocked)
      toast.warning("You cannot send messages to a blocked user.");
  };
  const handleFileUpload = (file) => {
    if (isBlocked) {
      toast.warning("Cannot send files to blocked user.");
      return;
    }
    dispatch(uploadFileAction(file, activeConversation._id));
  };
  const handleTyping = (t) => {
    if (activeConversation) sendTypingSignalSocket(activeConversation._id, t);
  };
  const handleCall = (callType = "audio") => {
    handleMenuClose();
    if (!activeConversation.isGroupChat) {
      const o = activeConversation.members.find(
        (m) => m._id !== currentUser._id,
      );
      if (o) {
        if (isBlocked) return toast.warning("Cannot call blocked user.");
        if (isCallInProgress || isReceivingCall || isMakingCall)
          return toast.warning("Already in a call.");
        dispatch(initiateCallAction(o, currentUser, callType));
      }
    }
  };

  const getOtherInfo = () => {
    if (!activeConversation.isGroupChat && activeConversation.members) {
      const o = activeConversation.members.find(
        (m) => m._id !== currentUser._id,
      );
      if (o) {
        const u = allUsers.find((x) => x._id === o._id);
        return u ? { ...o, ...u } : o;
      }
    }
    return null;
  };

  const other = getOtherInfo();
  const typingNames = (typingUsers[activeConversation._id] || [])
    .filter((id) => id !== currentUser._id)
    .map((id) => {
      const m = activeConversation.members.find((x) => x._id === id);
      return m ? m.username : "Someone";
    })
    .filter(Boolean);

  const handleMenuClose = () => setAnchorEl(null);
  const callDisabled =
    activeConversation.isGroupChat ||
    isCallInProgress ||
    isReceivingCall ||
    isMakingCall;

  const colors = {
    headerBg: isDark ? "#1E293B" : "#FFFFFF",
    headerBorder: isDark ? "#334155" : "#E2E8F0",
    headerText: isDark ? "#F8FAFC" : "#1E293B",
    hover: isDark ? "rgba(129, 140, 248, 0.1)" : "rgba(99, 102, 241, 0.06)",
    muted: "#64748B",
    accent: "#6366F1",
    dot: {
      online: "#10B981",
      offline: "#94A3B8",
    },
    msgArea: isDark ? "#0F172A" : "#F8FAFC",
    disabled: isDark ? "#475569" : "#CBD5E1",
  };

  return (
    <>
      <Box sx={{ display: "flex", flexDirection: "column", height: "100%" }}>
        {/* Header */}
        <Box
          sx={{
            px: 2.5,
            py: 1.5,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderBottom: `1px solid ${colors.headerBorder}`,
            backgroundColor: colors.headerBg,
          }}
        >
          <Box
            onClick={() => onToggleUserInfo && onToggleUserInfo()}
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 1.5,
              minWidth: 0,
              cursor: "pointer",
              borderRadius: "12px",
              py: 0.75,
              px: 1,
              transition: "all 0.2s ease",
              "&:hover": { backgroundColor: colors.hover },
            }}
          >
            <Avatar
              src={
                activeConversation.isGroupChat
                  ? activeConversation.groupAvatar
                  : getAvatarUrl(other?.avatar)
              }
              alt={
                activeConversation.isGroupChat
                  ? activeConversation.name
                  : other?.username
              }
              sx={{
                width: 42,
                height: 42,
                border: "2px solid",
                borderColor: colors.accent,
              }}
            />
            <Box sx={{ minWidth: 0 }}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                <Typography
                  variant="h6"
                  noWrap
                  sx={{
                    fontWeight: 600,
                    fontSize: "1rem",
                    color: colors.headerText,
                  }}
                >
                  {activeConversation.isGroupChat
                    ? activeConversation.name
                    : other?.firstName && other?.lastName
                      ? `${other.firstName} ${other.lastName}`
                      : other?.username}
                </Typography>
                {isBlocked && (
                  <Chip
                    label="Blocked"
                    size="small"
                    color="error"
                    sx={{
                      height: 20,
                      fontSize: "0.6875rem",
                      borderRadius: "6px",
                      fontWeight: 600,
                    }}
                  />
                )}
              </Box>
              {typingNames.length > 0 ? (
                <Box
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 0.5,
                    mt: 0.25,
                  }}
                >
                  <Typography
                    variant="caption"
                    sx={{
                      fontSize: "0.75rem",
                      color: colors.accent,
                      fontWeight: 500,
                    }}
                  >
                    {typingNames.join(", ")}{" "}
                    {typingNames.length === 1 ? "is" : "are"} typing
                  </Typography>
                  {[0, 1, 2].map((i) => (
                    <Box
                      key={i}
                      className="typing-dot"
                      sx={{
                        width: 4,
                        height: 4,
                        borderRadius: "50%",
                        backgroundColor: colors.accent,
                        opacity: 0.5 + i * 0.15,
                      }}
                    />
                  ))}
                </Box>
              ) : !activeConversation.isGroupChat && other ? (
                <Box
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 0.5,
                    mt: 0.25,
                  }}
                >
                  <Box
                    sx={{
                      width: 8,
                      height: 8,
                      borderRadius: "50%",
                      backgroundColor: other.online
                        ? colors.dot.online
                        : colors.dot.offline,
                    }}
                  />
                  <Typography
                    variant="caption"
                    sx={{ fontSize: "0.75rem", color: colors.muted }}
                  >
                    {other.online ? "Online" : "Offline"}
                  </Typography>
                </Box>
              ) : activeConversation.isGroupChat ? (
                <Typography
                  variant="caption"
                  sx={{ fontSize: "0.75rem", color: colors.muted, mt: 0.25 }}
                >
                  {activeConversation.members.length} members
                </Typography>
              ) : null}
            </Box>
          </Box>

          <Box sx={{ display: "flex", gap: 0.5 }}>
            <IconButton
              onClick={() => handleCall("audio")}
              disabled={callDisabled}
              size="small"
              sx={{
                color: colors.muted,
                "&:hover": { backgroundColor: colors.hover },
                "&.Mui-disabled": { color: colors.disabled },
              }}
            >
              <CallIcon sx={{ fontSize: 22 }} />
            </IconButton>
            <IconButton
              onClick={() => handleCall("video")}
              disabled={callDisabled}
              size="small"
              sx={{
                color: colors.muted,
                "&:hover": { backgroundColor: colors.hover },
                "&.Mui-disabled": { color: colors.disabled },
              }}
            >
              <VideocamIcon sx={{ fontSize: 22 }} />
            </IconButton>
            {activeConversation.isGroupChat && (
              <IconButton
                onClick={() => setGroupInfoOpen(true)}
                size="small"
                sx={{
                  color: colors.muted,
                  "&:hover": { backgroundColor: colors.hover },
                }}
              >
                <InfoOutlinedIcon sx={{ fontSize: 22 }} />
              </IconButton>
            )}
            <IconButton
              onClick={(e) => setAnchorEl(e.currentTarget)}
              size="small"
              sx={{
                color: colors.muted,
                "&:hover": { backgroundColor: colors.hover },
              }}
            >
              <MoreVertIcon sx={{ fontSize: 22 }} />
            </IconButton>
          </Box>

          <Menu
            anchorEl={anchorEl}
            open={Boolean(anchorEl)}
            onClose={handleMenuClose}
            PaperProps={{
              sx: {
                minWidth: 160,
                borderRadius: "12px",
                boxShadow: "0 8px 32px rgba(0,0,0,0.12)",
                border: `1px solid ${colors.headerBorder}`,
              },
            }}
          >
            <MenuItem
              onClick={handleClearChat}
              sx={{ borderRadius: "8px", mx: 0.5, fontSize: "0.875rem" }}
            >
              Clear Chat
            </MenuItem>
            {!activeConversation.isGroupChat && (
              <MenuItem
                onClick={handleBlockToggle}
                sx={{ borderRadius: "8px", mx: 0.5, fontSize: "0.875rem" }}
              >
                {blockedUsers.includes(
                  activeConversation.members.find(
                    (m) => m._id !== currentUser._id,
                  )?._id,
                )
                  ? "Unblock User"
                  : "Block User"}
              </MenuItem>
            )}
            <MenuItem
              onClick={() => {
                setAnchorEl(null);
                setBlockedUsersOpen(true);
              }}
              sx={{
                borderRadius: "8px",
                mx: 0.5,
                fontSize: "0.875rem",
                gap: 1,
              }}
            >
              <BlockIcon fontSize="small" /> Blocked Users
            </MenuItem>
          </Menu>
        </Box>

        {/* Blocked warning */}
        {isBlocked && (
          <Alert
            severity="warning"
            sx={{ mx: 2, mt: 1.5, borderRadius: "10px", fontSize: "0.8125rem" }}
            action={
              <Button
                size="small"
                onClick={handleBlockToggle}
                variant="contained"
                sx={{ borderRadius: "8px", fontSize: "0.75rem" }}
              >
                Unblock
              </Button>
            }
          >
            You blocked this user.
          </Alert>
        )}

        {/* Messages Area */}
        <Box
          ref={containerRef}
          sx={{
            flex: 1,
            overflowY: "auto",
            px: 3,
            py: 2,
            display: "flex",
            flexDirection: "column-reverse",
            backgroundColor: colors.msgArea,
          }}
        >
          <div ref={messagesEndRef} />
          {loadingOlderMessages && (
            <Box sx={{ py: 2 }}>
              {[...Array(3)].map((_, i) => (
                <MsgSkeleton key={i} />
              ))}
            </Box>
          )}
          {!loadingOlderMessages &&
            hasMoreOlderMessages &&
            messages.length > 0 && (
              <Box display="flex" justifyContent="center" sx={{ py: 1.5 }}>
                <Button
                  onClick={handleLoadOlder}
                  size="small"
                  variant="text"
                  sx={{
                    borderRadius: "8px",
                    textTransform: "none",
                    fontWeight: 600,
                    fontSize: "0.8125rem",
                    color: colors.accent,
                  }}
                >
                  Load older messages
                </Button>
              </Box>
            )}
          {loadingMessages && messages.length === 0 ? (
            <Box sx={{ py: 2 }}>
              {[...Array(5)].map((_, i) => (
                <MsgSkeleton key={i} />
              ))}
            </Box>
          ) : (
            <Box>
              {grouped.map((g, gi) => (
                <React.Fragment key={g.date || `g-${gi}`}>
                  {g.date && <DateSeparator date={g.date} />}
                  {g.messages.map((msg, mi) => (
                    <MessageItem
                      key={msg._id || `m-${gi}-${mi}`}
                      message={msg}
                      isOwnMessage={msg.sender._id === currentUser._id}
                    />
                  ))}
                </React.Fragment>
              ))}
              <div ref={messagesEndRef} />
            </Box>
          )}
        </Box>

        <MessageInput
          onSendMessage={handleSend}
          onFileUpload={handleFileUpload}
          onTyping={handleTyping}
          disabled={isBlocked}
        />
      </Box>

      {activeConversation.isGroupChat && (
        <GroupInfoModal
          open={isGroupInfoOpen}
          onClose={() => setGroupInfoOpen(false)}
          conversation={activeConversation}
          currentUser={currentUser}
        />
      )}
      <Dialog
        open={isBlockedUsersOpen}
        onClose={() => setBlockedUsersOpen(false)}
        fullWidth
        maxWidth="sm"
        PaperProps={{ sx: { borderRadius: "16px", height: "70vh" } }}
      >
        <BlockedUsersList onClose={() => setBlockedUsersOpen(false)} />
      </Dialog>
    </>
  );
};

export default ChatWindow;
