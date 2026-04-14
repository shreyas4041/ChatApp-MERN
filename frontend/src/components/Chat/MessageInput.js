import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  IconButton,
  Paper,
  Box,
  Popover,
  Chip,
  Tooltip,
  TextField,
  Typography,
  CircularProgress,
  Fade,
} from "@mui/material";
import SendIcon from "@mui/icons-material/Send";
import AttachFileIcon from "@mui/icons-material/AttachFile";
import MoodIcon from "@mui/icons-material/Mood";
import CancelIcon from "@mui/icons-material/Cancel";
import InsertDriveFileIcon from "@mui/icons-material/InsertDriveFile";
import ImageIcon from "@mui/icons-material/Image";
import VideoFileIcon from "@mui/icons-material/VideoFile";
import AudioFileIcon from "@mui/icons-material/AudioFile";
import EmojiPicker, { EmojiStyle } from "emoji-picker-react";

const MessageInput = ({ onSendMessage, onFileUpload, onTyping, disabled }) => {
  const [message, setMessage] = useState("");
  const [stagedFile, setStagedFile] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef(null);
  const [emojiPickerAnchor, setEmojiPickerAnchor] = useState(null);
  const typingTimeoutRef = useRef(null);
  const textFieldRef = useRef(null);

  const handleMessageChange = (e) => {
    setMessage(e.target.value);
    if (onTyping) {
      onTyping(true);
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => {
        onTyping(false);
      }, 1500);
    }
  };

  useEffect(() => {
    return () => {
      clearTimeout(typingTimeoutRef.current);
    };
  }, []);

  const handleSubmit = (e) => {
    if (e) e.preventDefault();

    const textMessage = message.trim();

    if ((textMessage || stagedFile) && !disabled) {
      if (textMessage) {
        onSendMessage(textMessage, "text");
      }
      if (stagedFile) {
        setIsUploading(true);
        onFileUpload(stagedFile);
        setIsUploading(false);
      }

      setMessage("");
      setStagedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = null;
      if (onTyping) {
        onTyping(false);
        clearTimeout(typingTimeoutRef.current);
      }
      textFieldRef.current?.focus();
    }
  };

  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (file) setStagedFile(file);
  };

  const removeStagedFile = () => {
    setStagedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = null;
  };

  const handleEmojiClick = (emojiData) => {
    if (textFieldRef.current) {
      const input = textFieldRef.current.querySelector("input, textarea");
      if (input) {
        const currentCursorPosition = input.selectionStart || 0;
        const textBeforeCursor = message.substring(0, currentCursorPosition);
        const textAfterCursor = message.substring(currentCursorPosition);

        setMessage(textBeforeCursor + emojiData.emoji + textAfterCursor);
        setTimeout(() => {
          const newCursorPosition =
            currentCursorPosition + emojiData.emoji.length;
          input.setSelectionRange(newCursorPosition, newCursorPosition);
          input.focus();
        }, 0);
      }
    }
    setEmojiPickerAnchor(null);
  };

  const handleKeyPress = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const getFileIcon = (file) => {
    const mimeType = file?.type || "";
    if (mimeType.includes("image")) return <ImageIcon />;
    if (mimeType.includes("video")) return <VideoFileIcon />;
    if (mimeType.includes("audio")) return <AudioFileIcon />;
    return <InsertDriveFileIcon />;
  };

  return (
    <Box
      sx={{
        borderTop: (theme) => `1px solid ${theme.palette.divider}`,
        bgcolor: (theme) => theme.palette.background.paper,
        px: 3,
        py: 2,
        boxShadow: "0 -4px 20px rgba(0, 0, 0, 0.06)",
      }}
    >
      <Paper
        component="form"
        onSubmit={handleSubmit}
        sx={{
          p: 0,
          display: "flex",
          alignItems: "flex-end",
          width: "100%",
          boxShadow: "none",
          bgcolor: "transparent",
        }}
        elevation={0}
        square
      >
        {/* Icons */}
        <Tooltip
          title={
            disabled
              ? "Cannot attach files while user is blocked"
              : "Attach file"
          }
        >
          <span>
            <IconButton
              onClick={() => fileInputRef.current?.click()}
              disabled={disabled || isUploading}
              sx={{
                color: (theme) => theme.palette.primary.main,
                "&:hover": {
                  bgcolor: (theme) => theme.palette.action.hover,
                },
                mb: "6px",
                transition: "all 0.2s ease",
              }}
              aria-label="Attach file"
              size="medium"
            >
              {isUploading ? (
                <CircularProgress size={20} color="inherit" />
              ) : (
                <AttachFileIcon />
              )}
            </IconButton>
          </span>
        </Tooltip>
        <input
          type="file"
          ref={fileInputRef}
          style={{ display: "none" }}
          onChange={handleFileSelect}
          disabled={disabled || isUploading}
        />

        <Tooltip
          title={
            disabled
              ? "Cannot insert emoji while user is blocked"
              : "Insert emoji"
          }
        >
          <span>
            <IconButton
              onClick={(e) => setEmojiPickerAnchor(e.currentTarget)}
              disabled={disabled}
              sx={{
                color: (theme) => theme.palette.primary.main,
                "&:hover": {
                  bgcolor: (theme) => theme.palette.action.hover,
                },
                mb: "6px",
                transition: "all 0.2s ease",
              }}
              aria-label="Insert emoji"
              size="medium"
            >
              <MoodIcon />
            </IconButton>
          </span>
        </Tooltip>
        <Popover
          open={Boolean(emojiPickerAnchor)}
          anchorEl={emojiPickerAnchor}
          onClose={() => {
            setEmojiPickerAnchor(null);
            textFieldRef.current?.focus();
          }}
          anchorOrigin={{ vertical: "top", horizontal: "center" }}
          transformOrigin={{ vertical: "bottom", horizontal: "center" }}
          PaperProps={{
            sx: {
              borderRadius: 12,
              boxShadow: "0 10px 40px rgba(0, 0, 0, 0.2)",
              bgcolor: (theme) => theme.palette.background.paper,
              border: (theme) => `1px solid ${theme.palette.divider}`,
            },
          }}
        >
          <EmojiPicker
            onEmojiClick={handleEmojiClick}
            autoFocusSearch={false}
            emojiStyle={EmojiStyle.NATIVE}
            height={320}
            searchDisabled
            previewConfig={{ showPreview: false }}
            skinTonesDisabled
          />
        </Popover>

        {/* Text Field */}
        <Box sx={{ flexGrow: 1, mx: 1.5, position: "relative" }}>
          <TextField
            ref={textFieldRef}
            fullWidth
            variant="outlined"
            placeholder="Type a message..."
            value={message}
            onChange={handleMessageChange}
            onKeyPress={handleKeyPress}
            multiline
            maxRows={4}
            disabled={disabled}
            sx={{
              "& .MuiOutlinedInput-root": {
                borderRadius: 14,
                padding: "8px 14px",
                alignItems: "flex-start",
                "& fieldset": {
                  border: (theme) => `1px solid ${theme.palette.chat.inputBorder}`,
                },
                backgroundColor: (theme) => theme.palette.chat.inputBg,
                "&:hover fieldset": {
                  border: (theme) => `1px solid ${theme.palette.primary.main}`,
                },
                "&.Mui-focused fieldset": {
                  border: (theme) => `2px solid ${theme.palette.primary.main}`,
                },
                "&.Mui-disabled": {
                  bgcolor: (theme) => theme.palette.action.disabledBackground,
                  "& fieldset": {
                    border: (theme) => `1px solid ${theme.palette.divider}`,
                  },
                },
              },
              "& .MuiInputBase-input": {
                fontSize: "0.9375rem",
                color: (theme) => theme.palette.text.primary,
              },
            }}
            aria-label="Type a message"
          />
        </Box>

        {/* Send Button */}
        <Tooltip
          title={
            disabled
              ? "Cannot send message while user is blocked"
              : !message.trim() && !stagedFile
              ? "Type a message or attach a file to send"
              : "Send message"
          }
        >
          <span>
            <IconButton
              onClick={handleSubmit}
              disabled={disabled || (!message.trim() && !stagedFile)}
              sx={{
                bgcolor: (theme) => theme.palette.primary.main,
                color: (theme) => theme.palette.primary.contrastText,
                width: 44,
                height: 44,
                "&:hover": {
                  bgcolor: (theme) => theme.palette.primary.dark,
                  boxShadow: "0 4px 16px rgba(99, 102, 241, 0.4)",
                },
                "&:disabled": {
                  bgcolor: (theme) => theme.palette.action.disabledBackground,
                  color: (theme) => theme.palette.text.disabled,
                },
                mb: "6px",
                transition: "all 0.2s ease",
                borderRadius: 14,
                boxShadow: "0 2px 12px rgba(99, 102, 241, 0.3)",
              }}
              aria-label="Send message"
              size="medium"
            >
              <SendIcon />
            </IconButton>
          </span>
        </Tooltip>
      </Paper>

      {/* Staged File Display */}
      {stagedFile && (
        <Fade in={!!stagedFile}>
          <Box
            sx={{
              p: "8px 16px",
              display: "flex",
              alignItems: "center",
              backgroundColor: (theme) => theme.palette.action.hover,
              borderTop: (theme) => `1px solid ${theme.palette.divider}`,
              borderRadius: 8,
              mt: 1,
              boxShadow: "0 2px 8px rgba(0, 0, 0, 0.05)",
            }}
          >
            <Chip
              icon={getFileIcon(stagedFile)}
              label={stagedFile.name}
              onDelete={removeStagedFile}
              deleteIcon={<CancelIcon />}
              size="medium"
              variant="outlined"
              sx={{
                bgcolor: (theme) => theme.palette.background.paper,
                border: (theme) => `1px solid ${theme.palette.divider}`,
                "&:hover": {
                  bgcolor: (theme) => theme.palette.action.selected,
                },
                transition: "all 0.2s ease",
              }}
              aria-label={`Staged file ${stagedFile.name}`}
            />
            <Typography
              variant="caption"
              sx={{
                ml: 1,
                color: (theme) => theme.palette.text.secondary,
                fontSize: "0.75rem",
              }}
            >
              ({(stagedFile.size / 1024).toFixed(1)} KB)
            </Typography>
          </Box>
        </Fade>
      )}
    </Box>
  );
};

export default MessageInput;
