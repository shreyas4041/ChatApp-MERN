import React from "react";
import {
  List,
  ListItem,
  ListItemAvatar,
  Avatar,
  ListItemText,
  Typography,
  Box,
  Badge,
} from "@mui/material";
import { styled } from "@mui/material/styles";

const StyledBadge = styled(Badge)(({ theme, isonline }) => ({
  "& .MuiBadge-badge": {
    backgroundColor: isonline
      ? theme.palette.success.main
      : theme.palette.error.main,
    color: isonline ? theme.palette.success.main : theme.palette.error.main,
    boxShadow: `0 0 0 2px ${theme.palette.background.paper}`,
    "&::after": {
      position: "absolute",
      top: 0,
      left: 0,
      width: "100%",
      height: "100%",
      borderRadius: "50%",
      animation: isonline ? "ripple 1.2s infinite ease-in-out" : "none",
      border: "1px solid currentColor",
      content: '""',
    },
  },
  "@keyframes ripple": {
    "0%": { transform: "scale(.8)", opacity: 1 },
    "100%": { transform: "scale(2.4)", opacity: 0 },
  },
}));

const formatLastSeen = (lastSeenDate) => {
  if (!lastSeenDate) return "Offline";
  return `Last seen: ${new Date(lastSeenDate).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  })}`;
};

const UserList = ({ users, onUserSelect, currentUser }) => {
  if (!users || users.length === 0) {
    return (
      <Typography sx={{ p: 2, textAlign: "center", color: "text.secondary" }}>
        No users found.
      </Typography>
    );
  }

  return (
    <Box
      sx={{ height: "100%", overflowY: "auto", bgcolor: "background.paper" }}
    >
      {" "}
      {/* Added background color */}
      {/* You might add a search bar here */}
      {/* <TextField ... label="Search users" ... /> */}
      {/* List Title (Optional - if this is the main list page) */}
      <Typography
        variant="h6"
        sx={{
          p: 2,
          borderBottom: (theme) => `1px solid ${theme.palette.divider}`,
        }}
      >
        Contacts
      </Typography>
      <List dense sx={{ width: "100%", bgcolor: "transparent", p: 0 }}>
        {" "}
        {(users || [])
          .filter((u) => u._id !== currentUser?._id)
          .map((user) => (
            <ListItem
              button
              key={user._id}
              onClick={() => onUserSelect(user)}
              divider
              sx={{
                py: 1.5,
                px: 2,
                "&:hover": { bgcolor: "action.hover" },
              }}
            >
              <ListItemAvatar sx={{ minWidth: 48 }}>
                <StyledBadge
                  overlap="circular"
                  anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
                  variant="dot"
                  isonline={user.online ? 1 : 0}
                >
                  <Avatar
                    alt={user.username}
                    src={getAvatarUrl(user.avatar)}
                    sx={{ width: 40, height: 40 }}
                  />
                </StyledBadge>
              </ListItemAvatar>
              <ListItemText
                primary={user.username}
                secondary={
                  user.online ? "Online" : formatLastSeen(user.lastSeen)
                }
              />
            </ListItem>
          ))}
      </List>
    </Box>
  );
};

export default UserList;
