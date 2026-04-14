import React, { useState } from "react";
import { Link as RouterLink, useNavigate } from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
import { logout } from "../../redux/actions/authActions";
import { toggleTheme } from "../../redux/actions/themeActions";
import { disconnectSocket } from "../../services/socketService";
import {
  AppBar,
  Toolbar,
  Typography,
  Button,
  IconButton,
  Box,
  Tooltip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Avatar,
  Menu,
  MenuItem,
} from "@mui/material";
import Brightness4Icon from "@mui/icons-material/Brightness4";
import Brightness7Icon from "@mui/icons-material/Brightness7";
import ChatIcon from "@mui/icons-material/Chat";
import ContactsIcon from "@mui/icons-material/Contacts";
import PersonIcon from "@mui/icons-material/Person";
import ExitToAppIcon from "@mui/icons-material/ExitToApp";
import ProfileSettings from "../../pages/ProfileSettings";
import getAvatarUrl from "../../utils/avatarUtils";

import NotificationsIcon from "@mui/icons-material/Notifications";
import Badge from "@mui/material/Badge";
import NotificationList from "./NotificationList";
import { handleNotificationClick } from "../../redux/actions/notificationActions";

const Navbar = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { isAuthenticated, user } = useSelector((state) => state.auth);
  const unreadCount = useSelector((state) => state.notifications.unreadCount);
  const themeMode = useSelector((state) => state.theme.mode);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [notificationAnchorEl, setNotificationAnchorEl] = useState(null);
  const [profileMenuAnchorEl, setProfileMenuAnchorEl] = useState(null);
  const isProfileMenuOpen = Boolean(profileMenuAnchorEl);
  const isNotificationOpen = Boolean(notificationAnchorEl);

  const handleLogout = () => {
    dispatch(logout());
    disconnectSocket();
    navigate("/auth");
  };

  const handleToggleTheme = () => {
    dispatch(toggleTheme());
  };

  const handleOpenProfileModal = () => {
    setIsProfileModalOpen(true);
    handleCloseProfileMenu();
  };

  const handleCloseProfileModal = () => {
    setIsProfileModalOpen(false);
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

  const handleNotificationItemClick = (notification) => {
    dispatch(handleNotificationClick(notification, navigate));
  };

  return (
    <AppBar position="static" sx={{ borderRadius: 0 }}>
      <Toolbar>
        <IconButton
          edge="start"
          color="inherit"
          aria-label="logo"
          component={RouterLink}
          to="/"
          sx={{ mr: 1 }}
        >
          <ChatIcon />
        </IconButton>
        <Typography
          variant="h6"
          component={RouterLink}
          to="/"
          sx={{ flexGrow: 1, color: "inherit", textDecoration: "none" }}
        >
          Bhuva's
        </Typography>

        <IconButton
          sx={{ ml: 1 }}
          onClick={handleToggleTheme}
          color="inherit"
          title={
            themeMode === "dark"
              ? "Switch to Light Mode"
              : "Switch to Dark Mode"
          }
        >
          {themeMode === "dark" ? <Brightness7Icon /> : <Brightness4Icon />}
        </IconButton>

        {isAuthenticated && user ? (
          <>
            <Tooltip title="Notifications">
              <IconButton
                color="inherit"
                onClick={handleOpenNotifications}
                sx={{ mx: 1 }}
              >
                <Badge badgeContent={unreadCount} color="error">
                  {" "}
                  <NotificationsIcon />
                </Badge>
              </IconButton>
            </Tooltip>

            <Tooltip title="Contacts & People">
              <IconButton
                color="inherit"
                component={RouterLink}
                to="/contacts" // Navigate to the ContactsPage
                sx={{ mx: 1 }}
              >
                <ContactsIcon />
              </IconButton>
            </Tooltip>

            <Box
              onClick={handleOpenProfileMenu}
              sx={{
                display: "flex",
                alignItems: "center",
                cursor: "pointer",
                mx: 1,
                "&:hover": { opacity: 0.8 },
              }}
            >
              <Avatar
                src={profileAvatarSrc}
                alt={user.username}
                sx={{ width: 32, height: 32, mr: 1 }}
              />
              <Typography
                sx={{ display: { xs: "none", sm: "block" }, color: "inherit" }}
              >
                Hi, {user.username}
              </Typography>
            </Box>

            <Menu
              id="profile-menu"
              anchorEl={profileMenuAnchorEl}
              open={isProfileMenuOpen}
              onClose={handleCloseProfileMenu}
              anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
              transformOrigin={{ vertical: "top", horizontal: "right" }}
            >
              <MenuItem onClick={handleOpenProfileModal}>
                <PersonIcon sx={{ mr: 1 }} fontSize="small" /> Profile
              </MenuItem>
              <MenuItem onClick={handleLogout}>
                <ExitToAppIcon sx={{ mr: 1 }} fontSize="small" /> Logout{" "}
              </MenuItem>
            </Menu>
            {/* <Button color="inherit" onClick={handleLogout}>
              Logout
            </Button> */}
          </>
        ) : (
          <>
            <Button color="inherit" component={RouterLink} to="/auth">
              Login
            </Button>
          </>
        )}
      </Toolbar>

      {/* Profile Settings Modal */}
      <Dialog
        open={isProfileModalOpen}
        onClose={handleCloseProfileModal}
        aria-labelledby="profile-dialog-title"
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle id="profile-dialog-title">Update Profile</DialogTitle>
        <DialogContent>
          <ProfileSettings />
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseProfileModal} color="primary">
            Close
          </Button>
        </DialogActions>
      </Dialog>

      {/* Notification List Popover */}
      <NotificationList
        open={isNotificationOpen} // <--- Control visibility
        anchorEl={notificationAnchorEl} // <--- Set anchor
        onClose={handleCloseNotifications} // <--- Set close handler
        navigate={navigate} // <--- Pass navigate function to the list component
      />
    </AppBar>
  );
};

export default Navbar;
