import React, { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import {
  Box,
  Typography,
  Paper,
  Avatar,
  IconButton,
  Tooltip,
  Menu,
  MenuItem,
  Divider,
  useMediaQuery,
  useTheme,
  Button,
  CircularProgress,
} from "@mui/material";

import Brightness4Icon from "@mui/icons-material/Brightness4";
import Brightness7Icon from "@mui/icons-material/Brightness7";
import ChatIcon from "@mui/icons-material/Chat";
import ContactsIcon from "@mui/icons-material/Contacts";
import PersonIcon from "@mui/icons-material/Person";
import ExitToAppIcon from "@mui/icons-material/ExitToApp";
import NotificationsIcon from "@mui/icons-material/Notifications";
import Badge from "@mui/material/Badge";
import SettingsIcon from "@mui/icons-material/Settings";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";

import { useDispatch } from "react-redux";
import { toggleTheme } from "../../redux/actions/themeActions";
import { logout } from "../../redux/actions/authActions";
import { useNavigate, useLocation } from "react-router-dom";
import getAvatarUrl from "../../utils/avatarUtils";

import { toast } from "react-toastify";

import ConversationList from "../Chat/ConversationList";
import ChatWindow from "../Chat/ChatWindow";
import NotificationList from "./NotificationList";

import {
  clearActiveConversation,
  fetchConversations,
  markConversationAsRead,
} from "../../redux/actions/chatActions";

import {
  initializeSocket,
  disconnectSocket,
  joinConversationSocket,
  leaveConversationSocket,
} from "../../services/socketService";

import store from "../../redux/store";

const AppLayout = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const theme = useTheme();

  const isSmallScreen = useMediaQuery(theme.breakpoints.down("sm"));

  const [notificationAnchorEl, setNotificationAnchorEl] = useState(null);

  const [profileMenuAnchorEl, setProfileMenuAnchorEl] = useState(null);

  const isProfileMenuOpen = Boolean(profileMenuAnchorEl);
  const isNotificationOpen = Boolean(notificationAnchorEl);

  const { isAuthenticated, user } = useSelector((state) => state.auth);
  const { activeConversation, conversations, loadingConversations } =
    useSelector((state) => state.chat);
  const unreadNotificationCount = useSelector(
    (state) => state.notifications.unreadCount
  );

  useEffect(() => {
    if (isAuthenticated && user) {
      console.log("AppLayout: Authenticated, fetching initial data...");

      dispatch(fetchConversations());
    }
  }, [dispatch, isAuthenticated, user]);

  useEffect(() => {
    let previousConversationId = null;

    if (activeConversation?._id) {
      previousConversationId = activeConversation._id;
    }

    if (activeConversation && activeConversation._id) {
      if (
        previousConversationId &&
        previousConversationId !== activeConversation._id
      ) {
        console.log(
          `AppLayout: Leaving socket room: ${previousConversationId}`
        );
        leaveConversationSocket(previousConversationId);
      }

      console.log(`AppLayout: Joining socket room: ${activeConversation._id}`);
      joinConversationSocket(activeConversation._id);

      dispatch(markConversationAsRead(activeConversation._id));
    } else if (!activeConversation && previousConversationId) {
      console.log(
        `AppLayout: Leaving socket room: ${previousConversationId} (active conversation cleared)`
      );
      leaveConversationSocket(previousConversationId);
    }

    return () => {
      const currentActiveConv = store.getState().chat.activeConversation;
      if (currentActiveConv?._id) {
        console.log(
          `AppLayout Cleanup: Leaving socket room ${currentActiveConv._id}`
        );
        leaveConversationSocket(currentActiveConv._id);
      }
    };
  }, [activeConversation?._id, dispatch]);

  const handleLogout = () => {
    dispatch(logout());

    navigate("/auth");
  };

  const handleToggleTheme = () => {
    dispatch(toggleTheme());
  };

  const handleOpenProfile = () => {
    navigate("/profile");
    handleCloseProfileMenu();
  };

  const handleOpenNotifications = (event) => {
    setNotificationAnchorEl(event.currentTarget);
  };

  const handleCloseNotifications = () => {
    setNotificationAnchorEl(null);
  };

  const handleOpenProfileMenu = (event) => {
    setProfileMenuAnchorEl(event.currentTarget);
  };

  const handleCloseProfileMenu = () => {
    setProfileMenuAnchorEl(null);
  };

  const profileAvatarSrc = user ? getAvatarUrl(user.avatar) : null;

  const showSidebar = !isSmallScreen || !activeConversation;

  const showMainContent = !isSmallScreen || activeConversation;

  return (
    <Box
      sx={{
        display: "flex",
        height: "100vh",
        width: "100%",
        overflow: "hidden",

        bgcolor: theme.palette.background.default,
      }}
    >
      {/* Left Sidebar */}
      {/* Render the sidebar only if the user is authenticated AND the showSidebar condition is true */}
      {/* Assumes AppLayout is only mounted when authenticated */}
      {user && showSidebar && (
        <Paper
          elevation={0}
          square
          sx={{
            width: { xs: "100%", sm: 300 },
            height: "100%",
            display: "flex",
            flexDirection: "column",

            borderRight: {
              xs: "none",
              sm: (theme) => `1px solid ${theme.palette.divider}`,
            },

            bgcolor: theme.palette.background.sidebar,
            flexShrink: 0,
            overflow: "hidden",
            position: "relative",
            zIndex: 1,
          }}
        >
          {/* Sidebar Header (App Title + Global Icons) - Placed within the sidebar itself */}
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              p: 2,

              borderBottom: (theme) => `1px solid ${theme.palette.divider}`,
              flexShrink: 0,
            }}
          >
            {/* App Logo/Title (Matches Navbar) */}
            <Box sx={{ display: "flex", alignItems: "center" }}>
              <ChatIcon sx={{ mr: 1, color: theme.palette.primary.main }} />{" "}
              {/* Chat icon with primary color */}
              <Typography
                variant="h6"
                sx={{ fontWeight: "bold", color: theme.palette.text.primary }}
              >
                Bhuva's
              </Typography>{" "}
              {/* App Title */}
            </Box>

            {/* Global Icons (Settings, Notifications, Contacts) - Matches Navbar */}
            <Box>
              {/* Settings Icon (Placeholder) */}
              <Tooltip title="Settings (Not Implemented)">
                <IconButton color="inherit" size="small" aria-label="Settings">
                  {" "}
                  {/* Added aria-label */}
                  <SettingsIcon />
                </IconButton>
              </Tooltip>

              {/* Notifications Icon with Badge (Matches Navbar) */}
              <Tooltip title="Notifications">
                <IconButton
                  color="inherit"
                  onClick={handleOpenNotifications}
                  size="small"
                  aria-label={`Show ${unreadNotificationCount} unread notifications`}
                >
                  {" "}
                  {/* Added aria-label and count */}
                  <Badge badgeContent={unreadNotificationCount} color="error">
                    <NotificationsIcon />
                  </Badge>
                </IconButton>
              </Tooltip>

              {/* Contacts & People Icon (Matches Navbar) */}
              <Tooltip title="Contacts & People">
                <IconButton
                  color="inherit"
                  onClick={() => navigate("/contacts")}
                  size="small"
                  aria-label="View contacts and people"
                >
                  <ContactsIcon />
                </IconButton>
              </Tooltip>
            </Box>
          </Box>

          {/* User Status/Profile Section */}
          {/* Render this section only if the user object is available */}
          {user && (
            <Box
              onClick={handleOpenProfileMenu}
              sx={{
                display: "flex",
                alignItems: "center",
                p: 2,
                cursor: "pointer",

                borderBottom: (theme) => `1px solid ${theme.palette.divider}`,
                "&:hover": { bgcolor: theme.palette.action.sidebarHover },
                flexShrink: 0,
              }}
            >
              {/* User Avatar */}
              <Avatar
                src={profileAvatarSrc}
                alt={user.username}
                sx={{ width: 36, height: 36, mr: 1.5 }}
              />
              {/* Username and Status */}
              <Box sx={{ flexGrow: 1, overflow: "hidden" }}>
                {" "}
                {/* Allow username to take space, hide overflow */}
                <Typography
                  variant="subtitle1"
                  noWrap
                  sx={{ color: theme.palette.text.primary }}
                >
                  {user.username}
                </Typography>{" "}
                {/* Username text */}
                <Box sx={{ display: "flex", alignItems: "center" }}>
                  {/* Status Indicator Dot */}
                  <Box
                    sx={{
                      width: 8,
                      height: 8,
                      borderRadius: "50%",

                      bgcolor: user.online
                        ? theme.palette.success.main
                        : theme.palette.error.main,
                      mr: 0.5,
                      flexShrink: 0,
                    }}
                  />
                  <Typography variant="caption" color="textSecondary" noWrap>
                    {user.online ? "Available" : "Offline"} {/* Status text */}
                  </Typography>
                </Box>
              </Box>
            </Box>
          )}

          {/* Conversation List Area */}
          {/* This Box contains the ConversationList component and handles its scrolling */}
          <Box sx={{ flexGrow: 1, overflowY: "auto" }}>
            {" "}
            {/* Flex grow to take remaining vertical space, enable vertical scrolling */}
            {/* Render the ConversationList component */}
            {/* Pass necessary props: conversations, select handler, current user, active convo ID, loading state */}
            <ConversationList
              conversations={conversations}
              onConversationSelect={(conv) => {
                dispatch({ type: "SET_ACTIVE_CONVERSATION", payload: conv });
              }}
              currentUser={user}
              activeConversationId={activeConversation?._id}
              loadingConversations={loadingConversations}
            />
          </Box>
        </Paper>
      )}

      {/* Main Content Area (Chat Window or Placeholder) */}
      {/* Render the main content area only if the user is authenticated AND the showMainContent condition is true */}
      {/* Assumes AppLayout is only mounted when authenticated */}
      {user && showMainContent && (
        <Box
          sx={{
            flexGrow: 1,
            height: "100%",
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
          }}
        >
          {/* Back button and Header for small screens when ChatWindow is active */}
          {/* Render this header only on small screens AND if a conversation is active */}
          {isSmallScreen && activeConversation && (
            <Box
              sx={{
                flexShrink: 0,
                p: 1,

                bgcolor: theme.palette.background.paper,

                borderBottom: (theme) => `1px solid ${theme.palette.divider}`,
                display: "flex",
                alignItems: "center",

                boxShadow: theme.shadows[1],
              }}
            >
              {/* Back Arrow Button */}
              <IconButton
                onClick={() => dispatch(clearActiveConversation())}
                size="small"
                aria-label="Back to conversations"
              >
                {/* Dispatch action to clear the active conversation state */}
                {/* This will cause showMainContent to potentially become false and showSidebar to potentially become true */}
                <ArrowBackIcon />
              </IconButton>
              {/* Display recipient name/group name in the header next to the back button */}
              <Typography
                variant="subtitle1"
                sx={{ ml: 1, flexGrow: 1, fontWeight: "bold" }}
                noWrap
              >
                {activeConversation?.isGroupChat
                  ? activeConversation?.name
                  : user
                  ? activeConversation?.members?.find(
                      (m) => m._id !== user?._id
                    )?.username || "Chat"
                  : "Chat"}{" "}
                {/* Optional chaining */}
              </Typography>
              {/* Placeholder for other header icons (Call, Info, Options) on small screen */}
              {/* These are handled within the ChatWindow component's header for larger screens */}
              {/* They would need to be conditionally rendered here and the handlers passed down if you want them visible alongside the back button */}
            </Box>
          )}

          {/* Render the main content: either the ChatWindow or the "Select a conversation" placeholder */}
          {activeConversation ? (
            <ChatWindow />
          ) : (
            <Box
              sx={{
                flexGrow: 1,
                display: "flex",
                flexDirection: "column",
                justifyContent: "center",
                alignItems: "center",
                height: "100%",

                bgcolor: theme.palette.background.default,
                color: theme.palette.text.secondary,
                p: 4,
              }}
            >
              {/* Placeholder Icon - Matches the Teams screenshot */}
              <Box
                sx={{
                  width: 80,
                  height: 80,
                  borderRadius: "50%",
                  bgcolor: theme.palette.primary.main,
                  color: theme.palette.common.white,
                  display: "flex",
                  justifyContent: "center",
                  alignItems: "center",
                  mb: 2,
                }}
              >
                <ChatIcon sx={{ fontSize: 50 }} /> {/* Chat icon */}
              </Box>

              {/* Placeholder Title */}
              <Typography
                variant="h5"
                gutterBottom
                sx={{ color: theme.palette.text.primary, fontWeight: "bold" }}
              >
                Welcome to Bhuva's Chat! {/* Update title */}
              </Typography>

              {/* Placeholder Subtitle */}
              <Typography variant="body1" color="textSecondary" sx={{ mb: 3 }}>
                Connect, collaborate, and get things done together.{" "}
                {/* Subtitle */}
              </Typography>

              {/* Placeholder Buttons - Matches the Teams screenshot */}
              <Box
                sx={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 1.5,
                }}
              >
                {" "}
                {/* Flex column for buttons, gap */}
                <Button
                  variant="contained"
                  color="primary"
                  startIcon={<ContactsIcon />}
                  onClick={() => navigate("/contacts")}
                  sx={{ textTransform: "none", borderRadius: 8 }}
                >
                  Manage Friends {/* Changed text */}
                </Button>
                <Button
                  variant="outlined"
                  color="primary"
                  startIcon={<GroupAddIcon />}
                  onClick={() => navigate("/contacts")}
                  sx={{ textTransform: "none", borderRadius: 8 }}
                >
                  Create Group {/* Text */}
                </Button>
              </Box>
            </Box>
          )}
        </Box>
      )}

      {/* Notification List Popover - Rendered outside the sidebar/main content flow */}
      {/* This component is rendered but its visibility is controlled by the 'open' prop */}
      <NotificationList
        open={Boolean(notificationAnchorEl)}
        anchorEl={notificationAnchorEl}
        onClose={handleCloseNotifications}
        navigate={navigate}
      />

      {/* Profile Menu Popover - Rendered outside the sidebar/main content flow */}
      <Menu
        id="profile-menu"
        anchorEl={profileMenuAnchorEl}
        open={Boolean(profileMenuAnchorEl)}
        onClose={handleCloseProfileMenu}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        PaperProps={{
          sx: {
            bgcolor: theme.palette.background.paper,
            borderRadius: theme.shape.borderRadius,
          },
        }}
      >
        {/* Profile MenuItem */}
        <MenuItem onClick={handleOpenProfile}>
          {" "}
          {/* Use handleOpenProfile to navigate */}
          <PersonIcon sx={{ mr: 1 }} fontSize="small" /> Profile{" "}
          {/* Icon and text */}
        </MenuItem>
        <Divider sx={{ my: 0.5 }} /> {/* Divider line */}
        {/* Logout MenuItem */}
        <MenuItem onClick={handleLogout}>
          <ExitToAppIcon sx={{ mr: 1 }} fontSize="small" /> Logout{" "}
          {/* Icon and text */}
        </MenuItem>
      </Menu>

      {/* Modals like Group Info and Add Member are rendered within ChatWindow or ConversationList */}
      {/* Their state and rendering are managed there, not directly in this AppLayout */}
    </Box>
  );
};

export default AppLayout;
