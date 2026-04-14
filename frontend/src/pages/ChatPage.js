import React, { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate, useLocation } from "react-router-dom";
import { useTheme } from "@mui/material/styles";
import {
  Box, CircularProgress, Typography, IconButton, Tooltip, Avatar, Badge, Divider,
} from "@mui/material";
import ChatIcon from "@mui/icons-material/Chat";
import ContactsIcon from "@mui/icons-material/Contacts";
import PersonIcon from "@mui/icons-material/Person";
import LogoutIcon from "@mui/icons-material/Logout";
import NotificationsNoneIcon from "@mui/icons-material/NotificationsNone";
import DarkModeIcon from "@mui/icons-material/DarkMode";
import LightModeIcon from "@mui/icons-material/LightMode";
import ConversationList from "../components/Chat/ConversationList";
import ChatWindow from "../components/Chat/ChatWindow";
import UserProfileSidebar from "../components/Chat/UserProfileSidebar";
import {
  fetchConversations, setActiveConversation,
} from "../redux/actions/chatActions";
import { fetchFriends, fetchPendingRequests } from "../redux/actions/friendRequestActions";
import { joinConversationSocket } from "../services/socketService";
import { toggleTheme } from "../redux/actions/themeActions";
import { logout } from "../redux/actions/authActions";
import { disconnectSocket } from "../services/socketService";
import CreateGroupModal from "../components/Chat/CreateGroupModal";
import ErrorBoundary from "../components/ErrorBoundary";
import { blockUser, unblockUser } from "../redux/actions/userActions";
import getAvatarUrl from "../utils/avatarUtils";

const NAV_ITEMS = [
  { icon: <ChatIcon />, label: "Chats", path: "/chat" },
  { icon: <ContactsIcon />, label: "Contacts", path: "/contacts" },
  { icon: <PersonIcon />, label: "Profile", path: "/profile" },
];

const ChatPage = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const theme = useTheme();
  const themeMode = useSelector((state) => state.theme.mode);
  const { conversations, loadingConversations, activeConversation } = useSelector((state) => state.chat);
  const { user: currentUser, isAuthenticated } = useSelector((state) => state.auth);
  const { friends, blockedUsers } = useSelector((state) => state.users);
  const unreadNotif = useSelector((state) => state.notifications.unreadCount);
  const [isCreateGroupModalOpen, setCreateGroupModalOpen] = useState(false);
  const [showUserInfo, setShowUserInfo] = useState(false);

  useEffect(() => {
    if (!isAuthenticated && !currentUser) navigate("/auth");
  }, [isAuthenticated, currentUser, navigate]);

  useEffect(() => {
    if (isAuthenticated) {
      dispatch(fetchConversations());
      dispatch(fetchFriends());
      dispatch(fetchPendingRequests());
    }
  }, [dispatch, isAuthenticated]);

  useEffect(() => { setShowUserInfo(false); }, [activeConversation?._id]);

  const handleConversationSelect = (conversation) => {
    if (activeConversation?._id !== conversation._id) {
      dispatch(setActiveConversation(conversation));
      joinConversationSocket(conversation._id);
    }
  };

  const handleToggleUserInfo = () => setShowUserInfo((prev) => !prev);

  const handleBlockUser = () => {
    if (activeConversation && !activeConversation.isGroupChat) {
      const otherMember = activeConversation.members.find((m) => m._id !== currentUser._id);
      if (otherMember) {
        const isBlocked = blockedUsers?.includes(otherMember._id);
        dispatch(isBlocked ? unblockUser(otherMember._id) : blockUser(otherMember._id));
      }
    }
  };

  const handleLogout = () => { dispatch(logout()); disconnectSocket(); navigate("/auth"); };

  const isOtherUserBlocked =
    activeConversation && !activeConversation.isGroupChat &&
    blockedUsers?.includes(activeConversation.members?.find((m) => m._id !== currentUser?._id)?._id);

  const isDark = themeMode === "dark";
  const colors = {
    mainBg: isDark ? "#0F172A" : "#F8FAFC",
    navBg: isDark ? "#1E293B" : "#1E293B",
    navDivider: "rgba(255,255,255,0.1)",
    navItemBg: isDark ? "rgba(255,255,255,0.05)" : "rgba(255,255,255,0.08)",
    navItemActiveBg: isDark ? "rgba(129, 140, 248, 0.2)" : "rgba(99, 102, 241, 0.15)",
    navText: "#94A3B8",
    navActive: "#818CF8",
    emptyText: "#94A3B8",
  };

  if (!isAuthenticated) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" height="100vh">
        <Typography variant="body1" color="text.secondary">Please log in to view chats.</Typography>
      </Box>
    );
  }

  if (loadingConversations && (!conversations || conversations.length === 0)) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" height="100vh"
        sx={{ backgroundColor: colors.mainBg }}>
        <CircularProgress size={32} sx={{ color: colors.navActive }} />
      </Box>
    );
  }

  const profileAvatarSrc = currentUser ? getAvatarUrl(currentUser.avatar) : null;

  return (
    <>
      <Box sx={{ display: "flex", height: "calc(100vh - 60px)", overflow: "hidden", backgroundColor: colors.mainBg }}>

        {/* ========== LEFT NAV BAR ========== */}
        <Box sx={{
          width: 72, minWidth: 72, height: "100%",
          display: "flex", flexDirection: "column", alignItems: "center",
          backgroundColor: colors.navBg,
          pt: 2, pb: 2,
          borderRight: "1px solid rgba(255,255,255,0.06)",
        }}>
          {/* App Logo */}
          <Box sx={{ mb: 2.5 }}>
            <Box sx={{
              width: 44, height: 44, borderRadius: "14px",
              background: "linear-gradient(135deg, #6366F1 0%, #818CF8 100%)",
              display: "flex", alignItems: "center", justifyContent: "center",
              boxShadow: "0 4px 16px rgba(99, 102, 241, 0.4)",
            }}>
              <ChatIcon sx={{ color: "#fff", fontSize: 24 }} />
            </Box>
          </Box>

          <Divider sx={{ width: 32, backgroundColor: colors.navDivider, mb: 2 }} />

          {/* Nav Items */}
          {NAV_ITEMS.map((item) => {
            const isActive = location.pathname === item.path;
            return (
              <Tooltip key={item.label} title={item.label} placement="right">
                <IconButton
                  onClick={() => navigate(item.path)}
                  sx={{
                    width: 48, height: 48, mb: 1,
                    borderRadius: "14px",
                    backgroundColor: isActive ? colors.navItemActiveBg : "transparent",
                    color: isActive ? colors.navActive : colors.navText,
                    transition: "all 0.2s ease",
                    "&:hover": {
                      backgroundColor: colors.navItemActiveBg,
                      color: colors.navActive,
                    },
                  }}
                >
                  {item.icon}
                </IconButton>
              </Tooltip>
            );
          })}

          {/* Spacer */}
          <Box sx={{ flex: 1 }} />

          {/* Bottom Actions */}
          <Tooltip title="Notifications" placement="right">
            <IconButton
              sx={{
                width: 48, height: 48, mb: 1, borderRadius: "14px",
                color: colors.navText,
                transition: "all 0.2s ease",
                "&:hover": { backgroundColor: colors.navItemActiveBg, color: colors.navActive },
              }}
            >
              <Badge badgeContent={unreadNotif} color="error"
                sx={{ "& .MuiBadge-badge": { fontSize: "0.65rem", minWidth: 16, height: 16, fontWeight: 600 } }}>
                <NotificationsNoneIcon />
              </Badge>
            </IconButton>
          </Tooltip>

          <Tooltip title={themeMode === "dark" ? "Light mode" : "Dark mode"} placement="right">
            <IconButton
              onClick={() => dispatch(toggleTheme())}
              sx={{
                width: 48, height: 48, mb: 1, borderRadius: "14px",
                color: colors.navText,
                transition: "all 0.2s ease",
                "&:hover": { backgroundColor: colors.navItemActiveBg, color: colors.navActive },
              }}
            >
              {themeMode === "dark" ? <LightModeIcon /> : <DarkModeIcon />}
            </IconButton>
          </Tooltip>

          <Divider sx={{ width: 32, backgroundColor: colors.navDivider, my: 1.5 }} />

          {/* User Avatar */}
          <Tooltip title={currentUser?.username || "User"} placement="right">
            <IconButton
              onClick={() => navigate("/profile")}
              sx={{ width: 48, height: 48, mt: 0.5, borderRadius: "14px", p: 0 }}
            >
              <Avatar src={profileAvatarSrc} alt={currentUser?.username}
                sx={{ 
                  width: 38, height: 38, 
                  border: "2px solid",
                  borderColor: colors.navActive,
                  boxShadow: "0 2px 8px rgba(99, 102, 241, 0.3)",
                }} />
            </IconButton>
          </Tooltip>

          <Tooltip title="Logout" placement="right">
            <IconButton
              onClick={handleLogout}
              sx={{
                width: 48, height: 48, mt: 1, borderRadius: "14px",
                color: "#64748B",
                transition: "all 0.2s ease",
                "&:hover": { backgroundColor: "rgba(239, 68, 68, 0.15)", color: "#EF4444" },
              }}
            >
              <LogoutIcon sx={{ fontSize: 22 }} />
            </IconButton>
          </Tooltip>
        </Box>

        {/* ========== CHAT LIST SIDEBAR ========== */}
        <Box sx={{
          width: { xs: "100%", sm: 320, md: 340 },
          minWidth: { sm: 320 },
          height: "100%",
          display: "flex",
          flexDirection: "column",
          backgroundColor: (t) => t.palette.background.paper,
          borderRight: (t) => `1px solid ${t.palette.divider}`,
        }}>
          <ConversationList
            conversations={conversations}
            onConversationSelect={handleConversationSelect}
            currentUser={currentUser}
            activeConversationId={activeConversation?._id}
            onOpenCreateGroupModal={() => setCreateGroupModalOpen(true)}
          />
        </Box>

        {/* ========== CHAT AREA ========== */}
        <Box sx={{ flex: 1, height: "100%", display: "flex", flexDirection: "column", minWidth: 0 }}>
          {activeConversation ? (
            <ChatWindow onToggleUserInfo={handleToggleUserInfo} />
          ) : (
            <Box display="flex" flexDirection="column" justifyContent="center" alignItems="center"
              height="100%" sx={{ backgroundColor: isDark ? "#0F172A" : "#F8FAFC" }}>
              <Box sx={{
                width: 100, height: 100, borderRadius: "32px",
                display: "flex", alignItems: "center", justifyContent: "center",
                background: isDark 
                  ? "linear-gradient(135deg, rgba(129, 140, 248, 0.2) 0%, rgba(99, 102, 241, 0.15) 100%)"
                  : "linear-gradient(135deg, rgba(99, 102, 241, 0.1) 0%, rgba(129, 140, 248, 0.08) 100%)",
                mb: 3,
                boxShadow: isDark 
                  ? "0 8px 32px rgba(99, 102, 241, 0.3)"
                  : "0 8px 32px rgba(99, 102, 241, 0.15)",
              }}>
                <ChatIcon sx={{ fontSize: 44, color: colors.navActive }} />
              </Box>
              <Typography variant="h5" sx={{ 
                color: isDark ? "#F8FAFC" : "#1E293B", 
                fontWeight: 700, 
                fontSize: "1.5rem", 
                mb: 1.5,
                letterSpacing: "-0.02em",
              }}>
                Welcome to Chat
              </Typography>
              <Typography variant="body1" sx={{ 
                color: colors.emptyText, 
                fontSize: "0.9375rem", 
                maxWidth: 340, 
                textAlign: "center", 
                lineHeight: 1.7,
                fontWeight: 400,
              }}>
                Select a conversation from the sidebar to start messaging
              </Typography>
            </Box>
          )}
        </Box>

        {/* ========== RIGHT INFO PANEL ========== */}
        {activeConversation && showUserInfo && (
          <Box sx={{
            width: 320, minWidth: 320, height: "100%",
            borderLeft: isDark ? "1px solid #334155" : "1px solid #E2E8F0",
            backgroundColor: isDark ? "#1E293B" : "#FFFFFF",
            animation: "slideRight 0.3s ease-out",
          }}>
            <ErrorBoundary>
              <UserProfileSidebar
                conversation={activeConversation}
                currentUser={currentUser}
                onClose={() => setShowUserInfo(false)}
                onBlockUser={handleBlockUser}
                isBlocked={isOtherUserBlocked}
              />
            </ErrorBoundary>
          </Box>
        )}
      </Box>

      <CreateGroupModal
        open={isCreateGroupModalOpen}
        onClose={() => setCreateGroupModalOpen(false)}
        friends={friends}
        currentUser={currentUser}
      />
    </>
  );
};

export default ChatPage;
