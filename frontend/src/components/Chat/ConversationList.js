import React, { useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  List,
  ListItem,
  ListItemAvatar,
  Avatar,
  ListItemText,
  Typography,
  Box,
  Badge,
  Button,
  TextField,
  InputAdornment,
  Skeleton,
} from "@mui/material";
import GroupIcon from "@mui/icons-material/Group";
import SearchIcon from "@mui/icons-material/Search";
import { alpha, styled, useTheme } from "@mui/material/styles";
import getAvatarUrl from "../../utils/avatarUtils";
import { markConversationAsRead } from "../../redux/actions/chatActions";
import GroupAddIcon from "@mui/icons-material/GroupAdd";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import DeleteIcon from "@mui/icons-material/Delete";
import { IconButton, Menu, MenuItem } from "@mui/material";
import { deleteConversation } from "../../redux/actions/chatActions";

const ConversationSkeleton = () => (
  <ListItem
    sx={{
      py: 1.5,
      px: 2,
      borderBottom: (theme) => `1px solid ${theme.palette.divider}`,
    }}
  >
    <ListItemAvatar sx={{ minWidth: 52 }}>
      <Skeleton variant="circular" width={44} height={44} />
    </ListItemAvatar>
    <ListItemText
      primary={<Skeleton variant="text" width="60%" />}
      secondary={<Skeleton variant="text" width="40%" />}
    />
  </ListItem>
);

const StyledBadge = styled(Badge)(({ theme, statusindicator }) => {
  const isBusy = statusindicator === "busy";
  const isOnline = statusindicator === "online";

  return {
    "& .MuiBadge-badge": {
      width: 12,
      height: 12,
      borderRadius: "50%",
      boxShadow: `0 0 0 2px ${theme.palette.background.paper}`,
      backgroundColor: isBusy
        ? theme.palette.error.main
        : isOnline
          ? theme.palette.success.main
          : "transparent",
      color: isBusy ? theme.palette.error.main : theme.palette.success.main,
      display: isBusy || isOnline ? "block" : "none",
      "&::after": {
        position: "absolute",
        top: 0,
        left: 0,
        width: "100%",
        height: "100%",
        borderRadius: "50%",
        animation:
          isBusy || isOnline ? "ripple 1.2s infinite ease-in-out" : "none",
        border: "1px solid currentColor",
        content: '""',
      },
    },
    "@keyframes ripple": {
      "0%": { transform: "scale(.8)", opacity: 1 },
      "100%": { transform: "scale(2.4)", opacity: 0 },
    },
  };
});

const getOtherMember = (conversation, currentUser) => {
  if (!conversation?.members || !currentUser) return null;
  return conversation.members.find((member) => member._id !== currentUser._id);
};

const ConversationList = ({
  conversations,
  onConversationSelect,
  currentUser,
  activeConversationId,
  onOpenCreateGroupModal,
}) => {
  const dispatch = useDispatch();
  const theme = useTheme();
  const { users: allUsersOnlineStatus } = useSelector((state) => state.users);
  const { isCallInProgress, isReceivingCall, isMakingCall, caller, callee } =
    useSelector((state) => state.call);
  const { loadingConversations, unreadCounts } = useSelector(
    (state) => state.chat,
  );
  const [searchTerm, setSearchTerm] = useState("");
  const [anchorEl, setAnchorEl] = useState(null);
  const [selectedConversationId, setSelectedConversationId] = useState(null);
  const unreadBg = alpha(
    theme.palette.primary.main,
    theme.palette.mode === "dark" ? 0.2 : 0.1,
  );
  const unreadHoverBg = alpha(
    theme.palette.primary.main,
    theme.palette.mode === "dark" ? 0.28 : 0.16,
  );
  const selectedBg = alpha(
    theme.palette.primary.main,
    theme.palette.mode === "dark" ? 0.24 : 0.12,
  );

  const handleConversationSelect = (conv) => {
    onConversationSelect(conv);
    if (unreadCounts[conv._id] > 0) {
      dispatch(markConversationAsRead(conv._id));
    }
  };

  const handleMenuOpen = (event, conversationId) => {
    setAnchorEl(event.currentTarget);
    setSelectedConversationId(conversationId);
  };

  const handleMenuClose = () => {
    setAnchorEl(null);
    setSelectedConversationId(null);
  };

  const handleDeleteConversation = () => {
    if (selectedConversationId) {
      dispatch(deleteConversation(selectedConversationId));
    }
    handleMenuClose();
  };

  const getDisplayData = React.useCallback(
    (conv) => {
      let name = "Unknown Chat";
      let avatarSrc = null;
      let isOnline = false;
      let statusIndicator = "offline";

      if (conv.isGroupChat) {
        name = conv.name || "New Group";
        avatarSrc = conv.groupAvatar || null;
      } else {
        const otherMember = getOtherMember(conv, currentUser);

        if (otherMember) {
          name = otherMember.username || "Unknown User";
          avatarSrc = getAvatarUrl(otherMember.avatar);
          const userOnlineInfo = allUsersOnlineStatus.find(
            (u) => u._id === otherMember._id,
          );
          isOnline = userOnlineInfo
            ? userOnlineInfo.online || false
            : otherMember.online || false;

          const callPeerId =
            caller?._id === currentUser?._id ? callee?._id : caller?._id;
          const isBusy =
            (isCallInProgress || isReceivingCall || isMakingCall) &&
            callPeerId === otherMember._id;

          statusIndicator = isBusy ? "busy" : isOnline ? "online" : "offline";
        }
      }
      const finalAvatarSrc = avatarSrc || null;

      return { name, finalAvatarSrc, isOnline, statusIndicator };
    },
    [
      allUsersOnlineStatus,
      currentUser,
      caller,
      callee,
      isCallInProgress,
      isReceivingCall,
      isMakingCall,
    ],
  );

  const filteredConversations = useMemo(() => {
    if (!searchTerm) {
      return conversations;
    }
    const lowerCaseSearchTerm = searchTerm.toLowerCase();

    return (conversations || []).filter((conv) => {
      if (conv.isGroupChat) {
        return conv.name?.toLowerCase().includes(lowerCaseSearchTerm);
      } else {
        const otherMember = getOtherMember(conv, currentUser);
        return otherMember?.username
          ?.toLowerCase()
          .includes(lowerCaseSearchTerm);
      }
    });
  }, [conversations, searchTerm, currentUser, getOtherMember]);

  const formatTimestamp = (timestamp) => {
    const date = new Date(timestamp);
    const today = new Date();
    if (
      date.getDate() === today.getDate() &&
      date.getMonth() === today.getMonth() &&
      date.getFullYear() === today.getFullYear()
    ) {
      return date.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });
    }
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
  };

  return (
    <Box
      sx={{
        height: "100%",
        display: "flex",
        flexDirection: "column",
        bgcolor: "background.paper",
      }}
    >
      <Box
        sx={{
          p: 2.5,
          borderBottom: (theme) => `1px solid ${theme.palette.divider}`,
          background: theme.palette.mode === "dark"
            ? "linear-gradient(180deg, #1E293B 0%, #0F172A 100%)"
            : "linear-gradient(180deg, #FFFFFF 0%, #F8FAFC 100%)",
        }}
      >
        <Typography variant="h6" sx={{ fontWeight: 700, mb: 0.5, letterSpacing: "-0.01em" }}>
          Chats
        </Typography>
        <TextField
          fullWidth
          variant="outlined"
          placeholder="Search conversations..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          size="small"
          sx={{ mt: 1.5 }}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon sx={{ fontSize: 20, color: "text.secondary" }} />
              </InputAdornment>
            ),
          }}
        />
        <Button
          variant="contained"
          startIcon={<GroupAddIcon />}
          onClick={onOpenCreateGroupModal}
          sx={{ mt: 2, width: "100%", py: 1, fontWeight: 600 }}
        >
          Create Group
        </Button>
      </Box>

      <Box sx={{ flexGrow: 1, overflowY: "auto", p: 0 }}>
        {loadingConversations &&
        (!conversations || conversations.length === 0) ? (
          // Show skeleton while loading conversations
          <List sx={{ width: "100%", bgcolor: "background.paper", p: 0 }}>
            {[...Array(5)].map((_, index) => (
              <ConversationSkeleton key={index} />
            ))}
          </List>
        ) : filteredConversations?.length === 0 ? (
          <Typography
            sx={{ p: 2, textAlign: "center", color: "text.secondary" }}
          >
            {searchTerm.trim() === ""
              ? "No conversations yet."
              : "No conversations found."}
          </Typography>
        ) : (
          <List dense sx={{ width: "100%", bgcolor: "background.paper", p: 0 }}>
            {(filteredConversations || []).map((conv) => {
              const { name, finalAvatarSrc, isOnline, statusIndicator } =
                getDisplayData(conv);
              const lastMessage = conv.lastMessage;
              const isActive = conv._id === activeConversationId;
              const otherMember = getOtherMember(conv, currentUser);
              const unreadCount = unreadCounts[conv._id] || 0;
              return (
                <ListItem
                  button
                  key={conv._id}
                  onClick={() => handleConversationSelect(conv)}
                  selected={isActive}
                  sx={{
                    py: 2,
                    px: 2.5,
                    bgcolor: isActive
                      ? selectedBg
                      : unreadCount > 0
                        ? unreadBg
                        : "transparent",
                    "&:hover": {
                      bgcolor: isActive
                        ? selectedBg
                        : unreadCount > 0
                          ? unreadHoverBg
                          : "action.hover",
                    },
                    borderBottom: (theme) =>
                      `1px solid ${theme.palette.divider}`,
                    transition: "all 0.2s ease",
                    borderRadius: 0,
                    mx: 0,
                  }}
                >
                  <Box
                    sx={{ flexGrow: 1, display: "flex", alignItems: "center" }}
                  >
                    <ListItemAvatar sx={{ minWidth: 56 }}>
                      {conv.isGroupChat ? (
                        <Badge
                          badgeContent={unreadCount}
                          color="primary"
                          overlap="circular"
                          invisible={unreadCount === 0}
                          anchorOrigin={{ vertical: "top", horizontal: "left" }}
                          sx={{
                            "& .MuiBadge-badge": {
                              fontWeight: 700,
                              minWidth: 20,
                              height: 20,
                              fontSize: "0.7rem",
                              boxShadow: `0 0 0 2px ${theme.palette.background.paper}`,
                            },
                          }}
                        >
                          <Avatar
                            alt={name}
                            src={finalAvatarSrc}
                            sx={{ 
                              width: 44, 
                              height: 44,
                              bgcolor: "primary.main",
                            }}
                          >
                            <GroupIcon />
                          </Avatar>
                        </Badge>
                      ) : (
                        <Badge
                          badgeContent={unreadCount}
                          color="primary"
                          overlap="circular"
                          invisible={unreadCount === 0}
                          anchorOrigin={{ vertical: "top", horizontal: "left" }}
                          sx={{
                            "& .MuiBadge-badge": {
                              fontWeight: 700,
                              minWidth: 20,
                              height: 20,
                              fontSize: "0.7rem",
                              boxShadow: `0 0 0 2px ${theme.palette.background.paper}`,
                            },
                          }}
                        >
                          <StyledBadge
                            overlap="circular"
                            anchorOrigin={{
                              vertical: "bottom",
                              horizontal: "right",
                            }}
                            variant="dot"
                            statusindicator={statusIndicator}
                          >
                            <Avatar
                              alt={otherMember?.username || name}
                              src={finalAvatarSrc}
                              sx={{ 
                                width: 44, 
                                height: 44,
                              }}
                            />
                          </StyledBadge>
                        </Badge>
                      )}
                    </ListItemAvatar>
                    <ListItemText
                      primary={
                        <Typography
                          variant="subtitle1"
                          noWrap
                          sx={{ 
                            fontWeight: isActive ? 600 : 500,
                            fontSize: "0.9375rem",
                          }}
                        >
                          {name}
                        </Typography>
                      }
                      secondary={
                        <Box
                          sx={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            width: "100%",
                            mt: 0.25,
                          }}
                        >
                          <Typography
                            variant="body2"
                            color="text.secondary"
                            noWrap
                            sx={{
                              flexGrow: 1,
                              mr: 1,
                              fontWeight:
                                unreadCount > 0 && !isActive ? 600 : 400,
                              fontSize: "0.8125rem",
                              color:
                                unreadCount > 0 && !isActive
                                  ? "text.primary"
                                  : "text.secondary",
                            }}
                          >
                            {lastMessage
                              ? `${
                                  lastMessage.sender?.username ===
                                  currentUser.username
                                    ? "You: "
                                    : (lastMessage.sender?.username || "") +
                                      ": "
                                }${lastMessage.content || "Sent an attachment"}`
                              : conv.isGroupChat
                                ? "Group created"
                                : "Chat started"}
                          </Typography>
                          {lastMessage && (
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              sx={{
                                flexShrink: 0,
                                fontSize: "0.6875rem",
                                fontWeight: 500,
                                color:
                                  unreadCount > 0 && !isActive
                                    ? "primary.main"
                                    : "text.secondary",
                              }}
                            >
                              {formatTimestamp(
                                lastMessage.timestamp || lastMessage.createdAt,
                              )}
                            </Typography>
                          )}
                        </Box>
                      }
                      secondaryTypographyProps={{ component: "div" }}
                    />
                  </Box>
                  <IconButton
                    onClick={(e) => {
                      e.stopPropagation();
                      handleMenuOpen(e, conv._id);
                    }}
                    aria-label="Conversation options"
                    sx={{ ml: 1, p: 1, color: "text.secondary" }}
                  >
                    <MoreVertIcon />
                  </IconButton>
                </ListItem>
              );
            })}
          </List>
        )}
      </Box>

      <Menu
        anchorEl={anchorEl}
        open={Boolean(anchorEl)}
        onClose={handleMenuClose}
      >
        <MenuItem onClick={handleDeleteConversation}>
          <DeleteIcon sx={{ mr: 1 }} fontSize="small" />
          Delete Conversation
        </MenuItem>
      </Menu>
    </Box>
  );
};

export default ConversationList;
