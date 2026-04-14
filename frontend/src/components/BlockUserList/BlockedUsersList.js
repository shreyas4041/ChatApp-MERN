import React from "react";
import { useSelector, useDispatch } from "react-redux";
import {
  Box,
  Typography,
  List,
  ListItem,
  ListItemAvatar,
  Avatar,
  ListItemText,
  Button,
  Divider,
  Paper,
} from "@mui/material";
import { unblockUser } from "../../redux/actions/userActions";
import { toast } from "react-toastify";

const BlockedUsersList = ({ onClose }) => {
  const dispatch = useDispatch();
  const { blockedUsers, users } = useSelector((state) => state.users);

  const blockedUsersDetails = blockedUsers
    .map((userId) => users.find((user) => user._id === userId))
    .filter(Boolean);

  const handleUnblockUser = (userId, username) => {
    dispatch(unblockUser(userId));
    toast.success(`Unblocked ${username} successfully!`, {
      position: "top-right",
    });
  };

  return (
    <Paper
      sx={{
        height: "100%",
        display: "flex",
        flexDirection: "column",

        borderRadius: 0,
        boxShadow: "0 4px 16px rgba(0, 0, 0, 0.1)",
      }}
      role="dialog"
      aria-label="Blocked users list"
    >
      {/* Header */}
      <Box
        sx={{
          p: 2,
          borderBottom: (theme) => `1px solid ${theme.palette.divider}`,
          bgcolor: (theme) => theme.palette.primary.main,
          color: (theme) => theme.palette.common.white,
          borderTopLeftRadius: 0,
          borderTopRightRadius: 0,
        }}
      >
        <Typography variant="h6" sx={{ fontWeight: 600, fontSize: "1.25rem" }}>
          Blocked Users
        </Typography>
      </Box>

      {/* List of Blocked Users */}
      <Box sx={{ flexGrow: 1, overflowY: "auto", p: 0 }}>
        {blockedUsersDetails.length === 0 ? (
          <Typography
            sx={{
              p: 3,
              textAlign: "center",
              color: (theme) => theme.palette.text.secondary,
              fontSize: "0.875rem",
            }}
          >
            No blocked users found.
          </Typography>
        ) : (
          <List sx={{ width: "100%", bgcolor: "background.paper", p: 0 }}>
            {blockedUsersDetails.map((user, index) => (
              <React.Fragment key={user._id}>
                <ListItem
                  sx={{
                    py: 2,
                    px: 3,
                    "&:hover": {
                      bgcolor: (theme) => theme.palette.action.hover,
                    },
                    transition: "background 0.3s ease",
                  }}
                  aria-label={`Blocked user ${user.username}`}
                >
                  <ListItemAvatar sx={{ minWidth: 48 }}>
                    <Avatar
                      src={user.avatar}
                      alt={user.username}
                      sx={{ width: 40, height: 40 }}
                    />
                  </ListItemAvatar>
                  <ListItemText
                    primary={
                      <Typography
                        variant="subtitle1"
                        sx={{
                          fontWeight: 500,
                          color: (theme) => theme.palette.text.primary,
                          fontSize: "0.875rem",
                        }}
                      >
                        {user.username}
                      </Typography>
                    }
                    secondary={
                      <Typography
                        variant="body2"
                        color="text.secondary"
                        sx={{ fontSize: "0.75rem" }}
                      >
                        {user.email || "No email provided"}
                      </Typography>
                    }
                  />
                  <Button
                    onClick={() => handleUnblockUser(user._id, user.username)}
                    sx={{
                      borderRadius: 8,
                      textTransform: "none",
                      bgcolor: (theme) => theme.palette.success.main,
                      color: (theme) => theme.palette.common.white,
                      "&:hover": {
                        bgcolor: (theme) => theme.palette.success.dark,
                      },
                      transition: "background 0.3s ease",
                    }}
                    aria-label={`Unblock ${user.username}`}
                  >
                    Unblock
                  </Button>
                </ListItem>
                {index < blockedUsersDetails.length - 1 && (
                  <Divider sx={{ bgcolor: (theme) => theme.palette.divider }} />
                )}
              </React.Fragment>
            ))}
          </List>
        )}
      </Box>

      {/* Close Button */}
      <Box
        sx={{
          p: 2,
          borderTop: (theme) => `1px solid ${theme.palette.divider}`,
        }}
      >
        <Button
          onClick={onClose}
          fullWidth
          sx={{
            borderRadius: 8,
            textTransform: "none",
            bgcolor: (theme) => theme.palette.primary.main,
            color: (theme) => theme.palette.common.white,
            "&:hover": {
              bgcolor: (theme) => theme.palette.primary.dark,
            },
          }}
          aria-label="Close blocked users list"
        >
          Close
        </Button>
      </Box>
    </Paper>
  );
};

export default BlockedUsersList;
