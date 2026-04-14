import React from "react";
import { useSelector, useDispatch } from "react-redux";
import {
  Box,
  Typography,
  List,
  ListItem,
  ListItemText,
  Divider,
  Button,
  CircularProgress,
  Popover,
  Avatar,
  ListItemAvatar,
} from "@mui/material";
import { formatDistanceToNowStrict } from "date-fns";
import {
  handleNotificationClick,
  markAllNotificationsAsRead,
  deleteAllNotifications,
} from "../../redux/actions/notificationActions";
import PersonIcon from "@mui/icons-material/Person";
import MessageIcon from "@mui/icons-material/Message";
import GroupIcon from "@mui/icons-material/Group";
import CallMissedIcon from "@mui/icons-material/CallMissed";
import DeleteIcon from "@mui/icons-material/Delete";
import { useNavigate } from "react-router-dom";
import getAvatarUrl from "../../utils/avatarUtils";

const NotificationList = ({ open, anchorEl, onClose }) => {
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const { notifications, loading, error } = useSelector(
    (state) => state.notifications
  );

  const listMaxHeight = 300; // px

  const handleMarkAllRead = () => {
    dispatch(markAllNotificationsAsRead());
  };

  const handleClearAll = () => {
    if (
      window.confirm(
        "Are you sure you want to delete all notifications? This cannot be undone."
      )
    ) {
      dispatch(deleteAllNotifications());
    }
  };

  const getNotificationIcon = (type) => {
    switch (type) {
      case "friendRequest":
      case "friendRequestAccepted":
      case "friendRequestDeclined":
        return <PersonIcon fontSize="small" />;
      case "newMessage":
        return <MessageIcon fontSize="small" />;
      case "callMissed":
        return <CallMissedIcon fontSize="small" />;
      case "groupInvite":
      case "groupMemberAdded":
      case "groupJoin":
      case "groupLeave":
      case "groupMemberRemoved":
      case "groupRenamed":
      case "groupDeleted":
        return <GroupIcon fontSize="small" />;
      default:
        return null;
    }
  };

  return (
    <Popover
      open={open}
      anchorEl={anchorEl}
      onClose={onClose}
      anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      transformOrigin={{ vertical: "top", horizontal: "right" }}
      PaperProps={{
        style: {
          width: 300,
          maxHeight: 400,
          overflow: "hidden",
        },
        elevation: 8,
      }}
    >
      <Box sx={{ display: "flex", flexDirection: "column", height: "100%" }}>
        <Box
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            p: 1.5,
            borderBottom: (theme) => `1px solid ${theme.palette.divider}`,
            flexShrink: 0,
          }}
        >
          <Typography variant="h6" component="div" sx={{ fontWeight: "bold" }}>
            Notifications
          </Typography>
          {!loading &&
            (notifications || []).length > 0 &&
            (notifications || []).some((n) => !n.isRead) && (
              <Button
                onClick={handleMarkAllRead}
                size="small"
                color="primary"
                sx={{ textTransform: "none" }}
              >
                Mark All Read
              </Button>
            )}
        </Box>
        {loading && (
          <Box
            sx={{
              display: "flex",
              justifyContent: "center",
              p: 2,
              flexGrow: 1,
            }}
          >
            <CircularProgress size={24} />
          </Box>
        )}
        {error && (
          <Typography color="error" sx={{ p: 2, flexGrow: 1 }}>
            Error loading notifications.
          </Typography>
        )}
        {!loading && !error && (notifications || []).length === 0 && (
          <Typography
            color="text.secondary"
            sx={{ p: 2, textAlign: "center", flexGrow: 1 }}
          >
            No notifications yet.
          </Typography>
        )}
        {!loading && (notifications || []).length > 0 && (
          <List
            dense
            sx={{
              width: "100%",
              p: 0,
              overflowY: "auto",
              maxHeight: listMaxHeight,
            }}
          >
            {(notifications || []).map((notification, index) => (
              <React.Fragment key={notification._id}>
                <ListItem
                  button
                  onClick={() =>
                    dispatch(handleNotificationClick(notification, navigate))
                  }
                  sx={{
                    bgcolor: notification.isRead
                      ? "transparent"
                      : "action.selected",
                    py: 1.5,
                    px: 2,
                    borderBottom: (theme) =>
                      index < (notifications || []).length - 1
                        ? `1px solid ${theme.palette.divider}`
                        : "none",
                    "&:hover": {
                      bgcolor: notification.isRead
                        ? "action.hover"
                        : "action.selected",
                    },
                  }}
                >
                  {notification.relatedUser?.avatar && (
                    <ListItemAvatar sx={{ minWidth: 48 }}>
                      <Avatar
                        src={getAvatarUrl(notification.relatedUser.avatar)}
                        alt={notification.relatedUser.username}
                        sx={{ width: 32, height: 32 }}
                      />
                    </ListItemAvatar>
                  )}
                  {!notification.relatedUser?.avatar && (
                    <ListItemAvatar sx={{ minWidth: 48 }}>
                      <Avatar
                        sx={{
                          width: 32,
                          height: 32,
                          bgcolor: (theme) => theme.palette.primary.light,
                        }}
                      >
                        {getNotificationIcon(notification.type)}
                      </Avatar>
                    </ListItemAvatar>
                  )}

                  <ListItemText
                    primary={
                      <Typography
                        variant="body2"
                        component="span"
                        fontWeight={notification.isRead ? "normal" : "bold"}
                      >
                        {notification.content}{" "}
                      </Typography>
                    }
                    secondary={
                      <Typography variant="caption" color="text.secondary">
                        {formatDistanceToNowStrict(
                          new Date(notification.createdAt),
                          { addSuffix: true }
                        )}
                      </Typography>
                    }
                  />
                </ListItem>
              </React.Fragment>
            ))}
          </List>
        )}
        {!loading && !error && (notifications || []).length > 0 && (
          <Box
            sx={{
              display: "flex",
              justifyContent: "center",
              p: 1,
              borderTop: (theme) => `1px solid ${theme.palette.divider}`,
              flexShrink: 0,
            }}
          >
            <Button
              onClick={handleClearAll}
              size="small"
              color="error"
              startIcon={<DeleteIcon fontSize="small" />}
              sx={{ textTransform: "none" }}
            >
              Clear All
            </Button>
          </Box>
        )}
      </Box>
    </Popover>
  );
};

export default NotificationList;
