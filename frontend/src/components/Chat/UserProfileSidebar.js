import React, { useMemo } from "react";
import {
  Avatar,
  Box,
  Button,
  Chip,
  Divider,
  IconButton,
  Stack,
  Typography,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import BlockIcon from "@mui/icons-material/Block";
import GroupIcon from "@mui/icons-material/Group";
import AlternateEmailIcon from "@mui/icons-material/AlternateEmail";
import EmailOutlinedIcon from "@mui/icons-material/EmailOutlined";
import AccessTimeIcon from "@mui/icons-material/AccessTime";
import getAvatarUrl from "../../utils/avatarUtils";

const formatLastSeen = (value) => {
  if (!value) return "Recently active";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Recently active";

  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
};

const UserProfileSidebar = ({
  conversation,
  currentUser,
  onClose,
  onBlockUser,
  isBlocked,
}) => {
  const otherUser = useMemo(() => {
    if (!conversation || conversation.isGroupChat) return null;

    return conversation.members?.find((member) => member._id !== currentUser?._id) || null;
  }, [conversation, currentUser?._id]);

  const details = useMemo(() => {
    if (conversation?.isGroupChat) {
      return {
        title: conversation.name || "Group chat",
        subtitle: `${conversation.members?.length || 0} members`,
        avatar: conversation.groupAvatar || "",
        isGroup: true,
      };
    }

    if (!otherUser) return null;

    const fullName = [otherUser.firstName, otherUser.lastName].filter(Boolean).join(" ");

    return {
      title: fullName || otherUser.username || "Unknown user",
      subtitle: otherUser.online ? "Online now" : `Last seen ${formatLastSeen(otherUser.lastSeen)}`,
      avatar: getAvatarUrl(otherUser.avatar),
      username: otherUser.username,
      email: otherUser.email,
      bio: otherUser.bio,
      isGroup: false,
      online: otherUser.online,
    };
  }, [conversation, otherUser]);

  if (!details) {
    return null;
  }

  return (
    <Box sx={{ height: "100%", display: "flex", flexDirection: "column" }}>
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          px: 2,
          py: 1.5,
          borderBottom: "1px solid #e8e8e8",
        }}
      >
        <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
          {details.isGroup ? "Group Info" : "Contact Info"}
        </Typography>
        <IconButton onClick={onClose} size="small" aria-label="Close info panel">
          <CloseIcon fontSize="small" />
        </IconButton>
      </Box>

      <Box sx={{ p: 3, overflowY: "auto", flex: 1 }}>
        <Stack spacing={2.5} alignItems="center">
          <Avatar
            src={details.avatar}
            alt={details.title}
            sx={{ width: 92, height: 92, boxShadow: "0 8px 24px rgba(0,0,0,0.08)" }}
          />

          <Box sx={{ textAlign: "center" }}>
            <Typography variant="h6" sx={{ fontWeight: 700, color: "#222222" }}>
              {details.title}
            </Typography>
            <Typography variant="body2" sx={{ color: "#777777", mt: 0.5 }}>
              {details.subtitle}
            </Typography>
          </Box>

          {!details.isGroup && (
            <Chip
              size="small"
              label={details.online ? "Available" : "Offline"}
              color={details.online ? "success" : "default"}
              sx={{ borderRadius: "8px" }}
            />
          )}
        </Stack>

        <Divider sx={{ my: 3 }} />

        <Stack spacing={2}>
          {details.isGroup ? (
            <Box sx={{ display: "flex", gap: 1.5, alignItems: "flex-start" }}>
              <GroupIcon sx={{ color: "#4db88c", mt: 0.25 }} />
              <Box>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  Members
                </Typography>
                <Typography variant="body2" sx={{ color: "#777777" }}>
                  {conversation.members?.map((member) => member.username).join(", ") || "No members"}
                </Typography>
              </Box>
            </Box>
          ) : (
            <>
              <Box sx={{ display: "flex", gap: 1.5, alignItems: "flex-start" }}>
                <AlternateEmailIcon sx={{ color: "#4db88c", mt: 0.25 }} />
                <Box>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    Username
                  </Typography>
                  <Typography variant="body2" sx={{ color: "#777777" }}>
                    @{details.username || "unknown"}
                  </Typography>
                </Box>
              </Box>

              <Box sx={{ display: "flex", gap: 1.5, alignItems: "flex-start" }}>
                <EmailOutlinedIcon sx={{ color: "#4db88c", mt: 0.25 }} />
                <Box>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    Email
                  </Typography>
                  <Typography variant="body2" sx={{ color: "#777777", wordBreak: "break-word" }}>
                    {details.email || "Not shared"}
                  </Typography>
                </Box>
              </Box>

              <Box sx={{ display: "flex", gap: 1.5, alignItems: "flex-start" }}>
                <AccessTimeIcon sx={{ color: "#4db88c", mt: 0.25 }} />
                <Box>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    Status
                  </Typography>
                  <Typography variant="body2" sx={{ color: "#777777" }}>
                    {details.subtitle}
                  </Typography>
                </Box>
              </Box>
            </>
          )}

          {!details.isGroup && details.bio && (
            <Box>
              <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>
                About
              </Typography>
              <Typography variant="body2" sx={{ color: "#777777", lineHeight: 1.7 }}>
                {details.bio}
              </Typography>
            </Box>
          )}
        </Stack>
      </Box>

      {!details.isGroup && (
        <Box sx={{ p: 2, borderTop: "1px solid #e8e8e8" }}>
          <Button
            fullWidth
            variant={isBlocked ? "outlined" : "contained"}
            color={isBlocked ? "inherit" : "error"}
            startIcon={<BlockIcon />}
            onClick={onBlockUser}
            sx={{ borderRadius: "10px", textTransform: "none", fontWeight: 600 }}
          >
            {isBlocked ? "Unblock User" : "Block User"}
          </Button>
        </Box>
      )}
    </Box>
  );
};

export default UserProfileSidebar;
