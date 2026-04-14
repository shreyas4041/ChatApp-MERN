import React, { useState } from "react";
import { useSelector, useDispatch } from "react-redux";
import {
  ListItem,
  Paper,
  Typography,
  Box,
  Avatar,
  IconButton,
  Menu,
  MenuItem,
  Dialog,
  DialogTitle,
  DialogContent,
  Button,
  DialogActions,
  Chip,
  TextField,
} from "@mui/material";
import MoreHorizIcon from "@mui/icons-material/MoreHoriz";
import ForwardIcon from "@mui/icons-material/Forward";
import ReplyIcon from "@mui/icons-material/Reply";
import DeleteIcon from "@mui/icons-material/Delete";
import DownloadIcon from "@mui/icons-material/Download";
import ForwardedIcon from "@mui/icons-material/Forward";
import { formatDistanceToNowStrict } from "date-fns";
import {
  deleteMessage,
  forwardMessageAction,
  updateMessage,
  addReaction,
} from "../../redux/actions/chatActions";
import MediaPreviewModal from "./MediaPreviewModal";
import { downloadFile } from "../../utils/downloadUtils";
import { API_URL } from "../../api";

const MessageItem = ({ message, isOwnMessage }) => {
  const dispatch = useDispatch();
  const currentUser = useSelector((state) => state.auth.user);
  const [anchorEl, setAnchorEl] = useState(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState(message.content || "");

  const paperBgColor = isOwnMessage
    ? (theme) =>
        `linear-gradient(135deg, ${theme.palette.primary.main} 0%, ${theme.palette.primary.dark} 100%)`
    : (theme) => theme.palette.background.paper;
  const textColor = isOwnMessage
    ? (theme) => theme.palette.common.white
    : (theme) => theme.palette.text.primary;
  const alignSelf = isOwnMessage ? "flex-end" : "flex-start";

  const REACTION_EMOJIS = ["❤️", "😂", "😮", "😢", "👍", "👎"];
  const [showReactions, setShowReactions] = useState(false);

  const handleMenuOpen = (event) => setAnchorEl(event.currentTarget);
  const handleMenuClose = () => {
    setAnchorEl(null);
    setShowReactions(false);
  };

  const handleReactionClick = (emoji) => {
    dispatch(addReaction(message._id, emoji));
    handleMenuClose();
  };

  const handleEditStart = () => {
    setIsEditing(true);
    setEditContent(message.content || "");
    handleMenuClose();
  };

  const handleEditSave = () => {
    if (editContent.trim() && editContent !== message.content) {
      dispatch(updateMessage(message._id, editContent.trim()));
    }
    setIsEditing(false);
  };

  const handleEditCancel = () => {
    setIsEditing(false);
    setEditContent(message.content || "");
  };

  const handleForward = () => {
    handleMenuClose();
    alert(
      "Forwarding needs a chat selection modal. For now, this would re-send to the current chat.",
    );
    const forwardData = {
      originalMessageContent: message.content,
      originalSenderId: message.sender._id,
      newConversationId: message.conversation._id,
      type: message.type,
      fileUrl: message.fileUrl,
      fileName: message.fileName,
      mimeType: message.mimeType,
    };
    dispatch(forwardMessageAction(forwardData));
  };

  const handleDeleteClick = () => {
    handleMenuClose();
    setDeleteDialogOpen(true);
  };

  const handleDeleteConfirm = () => {
    setDeleteDialogOpen(false);
    dispatch(deleteMessage(message._id));
  };

  const handleDeleteCancel = () => {
    setDeleteDialogOpen(false);
  };

  const handleOpenPreview = () => {
    setPreviewOpen(true);
  };

  const handleClosePreview = () => {
    setPreviewOpen(false);
  };

  const handleDownload = () => {
    const fileUrl = getFullFileUrl(message.fileUrl);
    downloadFile(fileUrl, message.fileName);
  };

  const getFullFileUrl = (relativePath) => {
    if (!relativePath) return null;
    const backendBaseUrl =
      API_URL?.replace("/api", "") || "http://localhost:8080";
    return `${backendBaseUrl}${relativePath}`;
  };

  const renderContent = () => {
    const fileUrl = message.fileUrl ? getFullFileUrl(message.fileUrl) : null;

    switch (message.type) {
      case "image":
        if (!fileUrl) {
          return (
            <Typography color="error" variant="body2">
              [Image not available]
            </Typography>
          );
        }
        return (
          <Box
            sx={{
              position: "relative",
              maxWidth: "300px",
              maxHeight: "300px",
              borderRadius: 12,
              overflow: "hidden",
              boxShadow: "0 4px 16px rgba(0, 0, 0, 0.2)",
              transition: "transform 0.2s",
              "&:hover": { transform: "scale(1.02)" },
              cursor: "pointer",
            }}
            onClick={handleOpenPreview}
            aria-label={`Preview image ${message.fileName || "attachment"}`}
          >
            <img
              src={fileUrl}
              alt={message.fileName || "Image attachment"}
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                display: "block",
              }}
            />
            <IconButton
              size="small"
              onClick={(e) => {
                e.stopPropagation();
                handleDownload();
              }}
              sx={{
                position: "absolute",
                bottom: 8,
                right: 8,
                bgcolor: "rgba(0,0,0,0.6)",
                color: "white",
                "&:hover": { bgcolor: "rgba(0,0,0,0.8)" },
              }}
              aria-label="Download image"
            >
              <DownloadIcon fontSize="small" />
            </IconButton>
          </Box>
        );
      case "video":
        if (!fileUrl) {
          return (
            <Typography color="error" variant="body2">
              [Video not available]
            </Typography>
          );
        }
        return (
          <Box
            sx={{
              position: "relative",
              maxWidth: "400px",
              maxHeight: "300px",
              borderRadius: 12,
              overflow: "hidden",
              boxShadow: "0 4px 16px rgba(0, 0, 0, 0.2)",
              cursor: "pointer",
            }}
            onClick={handleOpenPreview}
            aria-label={`Preview video ${message.fileName || "attachment"}`}
          >
            <video
              src={fileUrl}
              style={{
                width: "100%",
                height: "100%",
                display: "block",
              }}
            />
            <IconButton
              size="small"
              onClick={(e) => {
                e.stopPropagation();
                handleDownload();
              }}
              sx={{
                position: "absolute",
                bottom: 8,
                right: 8,
                bgcolor: "rgba(0,0,0,0.6)",
                color: "white",
                "&:hover": { bgcolor: "rgba(0,0,0,0.8)" },
              }}
              aria-label="Download video"
            >
              <DownloadIcon fontSize="small" />
            </IconButton>
          </Box>
        );
      case "audio":
        if (!fileUrl) {
          return (
            <Typography color="error" variant="body2">
              [Audio not available]
            </Typography>
          );
        }
        return (
          <Box
            sx={{
              maxWidth: "300px",
              position: "relative",
              borderRadius: 12,
              overflow: "hidden",
              boxShadow: "0 4px 16px rgba(0, 0, 0, 0.2)",
              bgcolor: (theme) => theme.palette.action.hover,
              p: 1,
            }}
          >
            <audio
              src={fileUrl}
              controls
              style={{ width: "100%", display: "block" }}
              aria-label={`Play audio ${message.fileName || "attachment"}`}
            />
            <IconButton
              size="small"
              onClick={handleDownload}
              sx={{
                position: "absolute",
                bottom: 16,
                right: 16,
                bgcolor: "rgba(0,0,0,0.6)",
                color: "white",
                "&:hover": { bgcolor: "rgba(0,0,0,0.8)" },
              }}
              aria-label="Download audio"
            >
              <DownloadIcon fontSize="small" />
            </IconButton>
          </Box>
        );
      case "file":
        if (!fileUrl) {
          return (
            <Typography color="error" variant="body2">
              [File not available]
            </Typography>
          );
        }
        const isPDF = message.mimeType === "application/pdf";
        return (
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              bgcolor: isOwnMessage
                ? "rgba(255,255,255,0.1)"
                : (theme) => theme.palette.action.hover,
              borderRadius: 8,
              p: 1,
              mt: 1,
              maxWidth: "300px",
              position: "relative",
              transition: "background 0.2s",
              "&:hover": {
                bgcolor: isOwnMessage
                  ? "rgba(255,255,255,0.2)"
                  : (theme) => theme.palette.action.selected,
              },
            }}
          >
            <DownloadIcon
              sx={{
                mr: 1,
                color: isOwnMessage
                  ? (theme) => theme.palette.common.white
                  : (theme) => theme.palette.text.secondary,
              }}
            />
            <Typography
              variant="body2"
              component="span"
              sx={{
                color: textColor,
                flexGrow: 1,
                fontWeight: 500,
              }}
            >
              {message.fileName || "Download File"}
              {message.fileSize &&
                ` (${(message.fileSize / 1024 / 1024).toFixed(2)} MB)`}
            </Typography>
            <Button
              size="small"
              onClick={handleDownload}
              sx={{
                ml: 1,
                color: textColor,
                textTransform: "none",
                "&:hover": {
                  bgcolor: isOwnMessage
                    ? "rgba(255,255,255,0.2)"
                    : (theme) => theme.palette.action.selected,
                },
              }}
              aria-label="Download file"
            >
              Download
            </Button>
            {isPDF && (
              <Button
                size="small"
                onClick={handleOpenPreview}
                sx={{
                  ml: 1,
                  color: textColor,
                  textTransform: "none",
                  "&:hover": {
                    bgcolor: isOwnMessage
                      ? "rgba(255,255,255,0.2)"
                      : (theme) => theme.palette.action.selected,
                  },
                }}
                aria-label="Preview PDF"
              >
                Preview
              </Button>
            )}
          </Box>
        );
      case "html":
        if (!message.content) return null;
        return (
          <Box
            className="ql-editor-content"
            sx={{
              wordBreak: "break-word",
              "& p": { margin: 0 },
              color: textColor,
              fontSize: "0.875rem",
            }}
            dangerouslySetInnerHTML={{ __html: message.content }}
          />
        );
      case "gif":
        if (!fileUrl) {
          return (
            <Typography color="error" variant="body2">
              [GIF not available]
            </Typography>
          );
        }
        return (
          <Box
            sx={{
              position: "relative",
              maxWidth: "250px",
              maxHeight: "200px",
              borderRadius: 12,
              overflow: "hidden",
              boxShadow: "0 4px 16px rgba(0, 0, 0, 0.2)",
              transition: "transform 0.2s",
              "&:hover": { transform: "scale(1.02)" },
              cursor: "pointer",
            }}
            onClick={handleOpenPreview}
            aria-label={`Preview GIF ${message.fileName || "attachment"}`}
          >
            <img
              src={fileUrl}
              alt={message.fileName || "GIF"}
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                display: "block",
              }}
            />
            <IconButton
              size="small"
              onClick={(e) => {
                e.stopPropagation();
                handleDownload();
              }}
              sx={{
                position: "absolute",
                bottom: 8,
                right: 8,
                bgcolor: "rgba(0,0,0,0.6)",
                color: "white",
                "&:hover": { bgcolor: "rgba(0,0,0,0.8)" },
              }}
              aria-label="Download GIF"
            >
              <DownloadIcon fontSize="small" />
            </IconButton>
          </Box>
        );
      default:
        return (
          <Typography
            variant="body1"
            sx={{
              wordBreak: "break-word",
              color: textColor,
              fontSize: "0.875rem",
            }}
          >
            {message.content}
          </Typography>
        );
    }
  };

  const renderStatus = () => {
    if (!isOwnMessage) return null;
    const isRead = message.readBy?.length > 1;
    return (
      <Typography
        variant="caption"
        sx={{
          display: "inline-block",
          ml: 1,
          color: isRead
            ? (theme) => theme.palette.secondary.main
            : (theme) => "rgba(255, 255, 255, 0.6)",
        }}
      >
        {isRead ? "✓✓" : "✓"}
      </Typography>
    );
  };

  return (
    <>
      <ListItem
        sx={{
          display: "flex",
          justifyContent: alignSelf,
          mb: 0.5,
          py: 0.25,
          px: 1,
          "&:hover .message-options": { opacity: 1 },
        }}
        aria-label={`Message from ${
          message.sender.username
        } at ${formatDistanceToNowStrict(
          new Date(message.timestamp || message.createdAt),
          { addSuffix: true },
        )}`}
      >
        <Box
          sx={{
            display: "flex",
            alignItems: "flex-start",
            flexDirection: isOwnMessage ? "row-reverse" : "row",
            maxWidth: "65%",
            position: "relative",
          }}
        >
          {!isOwnMessage && message.showAvatar !== false && (
            <Avatar
              src={message.sender.avatar}
              alt={message.sender.username}
              sx={{ width: 28, height: 28, mr: 1, mt: 0.25 }}
            />
          )}

          <Paper
            elevation={1}
            sx={{
              p: 1,
              background: paperBgColor,
              borderRadius: isOwnMessage
                ? "12px 12px 4px 12px"
                : "12px 12px 12px 4px",
              position: "relative",
              transition: "all 0.2s ease",
              minWidth: 60,
              "&:hover": {
                background: isOwnMessage
                  ? (theme) =>
                      `linear-gradient(135deg, ${theme.palette.primary.dark} 0%, ${theme.palette.primary.main} 100%)`
                  : (theme) => theme.palette.action.hover,
                boxShadow: "0 2px 8px rgba(0, 0, 0, 0.1)",
              },
            }}
          >
            {message.isForwarded && (
              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  mb: 1.5,
                  bgcolor: isOwnMessage
                    ? "rgba(255,255,255,0.2)"
                    : (theme) => theme.palette.action.hover,
                  borderRadius: 8,
                  px: 1,
                  py: 0.5,
                }}
              >
                <ForwardedIcon
                  fontSize="small"
                  sx={{
                    mr: 0.5,
                    color: isOwnMessage
                      ? (theme) => theme.palette.common.white
                      : (theme) => theme.palette.text.secondary,
                  }}
                />
                <Typography
                  variant="caption"
                  sx={{
                    color: isOwnMessage
                      ? "rgba(255,255,255,0.9)"
                      : (theme) => theme.palette.text.secondary,
                    fontStyle: "italic",
                    fontSize: "0.75rem",
                  }}
                >
                  Forwarded from {message.originalSender?.username || "Unknown"}
                </Typography>
              </Box>
            )}

            {!isOwnMessage &&
              !message.isForwarded &&
              message.showAvatar !== false && (
                <Typography
                  variant="caption"
                  sx={{
                    color: (theme) => theme.palette.text.primary,
                    fontWeight: 600,
                    mb: 0.5,
                    fontSize: "0.7rem",
                  }}
                >
                  {message.sender.username}
                </Typography>
              )}

            {isEditing ? (
              <Box sx={{ display: "flex", gap: 1, alignItems: "center" }}>
                <TextField
                  fullWidth
                  size="small"
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                  multiline
                  maxRows={4}
                  sx={{
                    "& .MuiInputBase-input": {
                      color: textColor,
                    },
                  }}
                />
                <Button
                  size="small"
                  onClick={handleEditSave}
                  variant="contained"
                >
                  Save
                </Button>
                <Button size="small" onClick={handleEditCancel}>
                  Cancel
                </Button>
              </Box>
            ) : (
              renderContent()
            )}

            {message.reactions && message.reactions.length > 0 && (
              <Box
                sx={{ display: "flex", flexWrap: "wrap", gap: 0.5, mt: 0.5 }}
              >
                {(() => {
                  const reactionCounts = message.reactions.reduce((acc, r) => {
                    if (r.emoji) {
                      acc[r.emoji] = (acc[r.emoji] || 0) + 1;
                    }
                    return acc;
                  }, {});
                  return Object.entries(reactionCounts).map(
                    ([emoji, count]) => (
                      <Chip
                        key={emoji}
                        label={`${emoji} ${count}`}
                        size="small"
                        sx={{ height: 18, fontSize: "0.65rem" }}
                      />
                    ),
                  );
                })()}
              </Box>
            )}

            <Typography
              variant="caption"
              sx={{
                display: "block",
                textAlign: isOwnMessage ? "right" : "left",
                color: isOwnMessage
                  ? "rgba(255,255,255,0.7)"
                  : (theme) => theme.palette.text.secondary,
                mt: isEditing ? 1 : 0.5,
                fontSize: "0.55rem",
              }}
            >
              {formatDistanceToNowStrict(
                new Date(message.timestamp || message.createdAt),
                { addSuffix: true },
              )}
              {message.isEdited && " (edited)"}
              {renderStatus()}
            </Typography>
          </Paper>

          <IconButton
            size="small"
            className="message-options"
            onClick={handleMenuOpen}
            sx={{
              opacity: 0,
              transition: "opacity 0.2s",
              alignSelf: "center",
              mx: 1,
              bgcolor: (theme) => theme.palette.background.paper,
              boxShadow: "0 2px 8px rgba(0, 0, 0, 0.1)",
              "&:hover": {
                bgcolor: (theme) => theme.palette.action.hover,
              },
            }}
            aria-label="Message options"
            aria-controls={anchorEl ? "message-menu" : undefined}
            aria-expanded={anchorEl ? "true" : undefined}
          >
            <MoreHorizIcon
              fontSize="small"
              sx={{ color: (theme) => theme.palette.text.secondary }}
            />
          </IconButton>
          <Menu
            id="message-menu"
            anchorEl={anchorEl}
            open={Boolean(anchorEl)}
            onClose={handleMenuClose}
            MenuListProps={{ "aria-labelledby": "message-options-button" }}
            PaperProps={{
              sx: {
                boxShadow: "0 4px 16px rgba(0, 0, 0, 0.1)",
                bgcolor: (theme) => theme.palette.background.paper,
              },
            }}
          >
            <MenuItem
              onClick={handleForward}
              sx={{
                py: 1.5,
                px: 2,
                "&:hover": {
                  bgcolor: (theme) => theme.palette.action.hover,
                },
              }}
            >
              <ForwardIcon sx={{ mr: 1 }} fontSize="small" />
              Forward
            </MenuItem>
            <MenuItem
              onClick={handleMenuClose}
              sx={{
                py: 1,
                px: 2,
                "&:hover": {
                  bgcolor: (theme) => theme.palette.action.hover,
                },
              }}
            >
              <ReplyIcon sx={{ mr: 1 }} fontSize="small" />
              Reply
            </MenuItem>
            <MenuItem
              onClick={() => setShowReactions(!showReactions)}
              sx={{
                py: 1,
                px: 2,
                "&:hover": {
                  bgcolor: (theme) => theme.palette.action.hover,
                },
              }}
            >
              <span sx={{ mr: 1 }}>😀</span>
              React
            </MenuItem>
            {showReactions && (
              <Box sx={{ display: "flex", py: 0.5, px: 1, gap: 0.5 }}>
                {REACTION_EMOJIS.map((emoji) => (
                  <IconButton
                    key={emoji}
                    size="small"
                    onClick={() => handleReactionClick(emoji)}
                    sx={{ fontSize: "1.2rem" }}
                  >
                    {emoji}
                  </IconButton>
                ))}
              </Box>
            )}
            {isOwnMessage && (
              <MenuItem
                onClick={handleEditStart}
                sx={{
                  py: 1,
                  px: 2,
                  "&:hover": {
                    bgcolor: (theme) => theme.palette.action.hover,
                  },
                }}
              >
                <DeleteIcon sx={{ mr: 1 }} fontSize="small" />
                Edit
              </MenuItem>
            )}
            <MenuItem
              onClick={handleDeleteClick}
              sx={{
                py: 1.5,
                px: 2,
                color: (theme) => theme.palette.error.main,
                "&:hover": {
                  bgcolor: (theme) => theme.palette.action.hover,
                },
              }}
            >
              <DeleteIcon sx={{ mr: 1 }} fontSize="small" />
              Delete
            </MenuItem>
          </Menu>
        </Box>
      </ListItem>

      <Dialog
        open={deleteDialogOpen}
        onClose={handleDeleteCancel}
        aria-labelledby="delete-message-dialog-title"
        sx={{
          "& .MuiDialog-paper": {
            borderRadius: 2,
            boxShadow: "0 4px 16px rgba(0, 0, 0, 0.15)",
            bgcolor: (theme) => theme.palette.background.paper,
          },
        }}
        TransitionProps={{
          timeout: 300,
        }}
      >
        <DialogTitle
          id="delete-message-dialog-title"
          sx={{
            bgcolor: (theme) => theme.palette.primary.main,
            color: (theme) => theme.palette.common.white,
            py: 1.5,
            borderTopLeftRadius: 2,
            borderTopRightRadius: 2,
            "& .MuiTypography-root": {
              fontWeight: 600,
              fontSize: "1.25rem",
            },
          }}
        >
          Delete Message?
        </DialogTitle>
        <DialogContent sx={{ p: 3 }}>
          <Typography sx={{ color: (theme) => theme.palette.text.primary }}>
            Are you sure you want to delete this message? This action cannot be
            undone.
          </Typography>
        </DialogContent>
        <DialogActions
          sx={{ p: 2, bgcolor: (theme) => theme.palette.background.paper }}
        >
          <Button
            onClick={handleDeleteCancel}
            sx={{
              borderRadius: 8,
              textTransform: "none",
              color: (theme) => theme.palette.text.secondary,
              "&:hover": {
                bgcolor: (theme) => theme.palette.action.hover,
              },
            }}
          >
            Cancel
          </Button>
          <Button
            onClick={handleDeleteConfirm}
            sx={{
              borderRadius: 8,
              textTransform: "none",
              bgcolor: (theme) => theme.palette.error.main,
              color: (theme) => theme.palette.common.white,
              "&:hover": {
                bgcolor: (theme) => theme.palette.error.dark,
              },
            }}
            autoFocus
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>

      {message.fileUrl && (
        <MediaPreviewModal
          open={previewOpen}
          onClose={handleClosePreview}
          fileUrl={getFullFileUrl(message.fileUrl)}
          fileName={message.fileName}
          fileType={message.type}
          mimeType={message.mimeType}
        />
      )}
    </>
  );
};

export default React.memo(MessageItem);
