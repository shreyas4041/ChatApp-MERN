import React from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  IconButton,
  Box,
  Typography,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import DownloadIcon from "@mui/icons-material/Download";

const MediaPreviewModal = ({
  open,
  onClose,
  fileUrl,
  fileName,
  fileType,
  mimeType,
}) => {
  // Function to determine how to render the media based on its type
  const renderMedia = () => {
    switch (fileType) {
      case "image":
      case "gif":
        return (
          <img
            src={fileUrl}
            alt={fileName || "Media"}
            style={{
              maxWidth: "100%",
              maxHeight: "70vh",
              objectFit: "contain",
              borderRadius: "8px",
            }}
          />
        );
      case "video":
        return (
          <video
            src={fileUrl}
            controls
            style={{
              maxWidth: "100%",
              maxHeight: "70vh",
              borderRadius: "8px",
            }}
          />
        );
      case "audio":
        return (
          <audio
            src={fileUrl}
            controls
            style={{
              width: "100%",
              maxWidth: "400px",
            }}
          />
        );
      case "file":
        if (mimeType === "application/pdf") {
          return (
            <Box
              sx={{
                width: "100%",
                height: "70vh",
                border: "1px solid #e0e0e0",
                borderRadius: "8px",
                overflow: "hidden",
              }}
            >
              <iframe
                src={fileUrl}
                title={fileName || "PDF Preview"}
                style={{
                  width: "100%",
                  height: "100%",
                  border: "none",
                }}
              />
            </Box>
          );
        }
        return (
          <Typography variant="body1" color="textSecondary">
            Preview not available for this file type.{" "}
            <a
              href={fileUrl}
              download={fileName || true}
              style={{ color: "#1976d2", textDecoration: "none" }}
            >
              Download to view
            </a>
          </Typography>
        );
      default:
        return (
          <Typography variant="body1" color="error">
            Unsupported media type
          </Typography>
        );
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="md"
      fullWidth
      sx={{
        "& .MuiDialog-paper": {
          borderRadius: "12px",
          bgcolor: "background.paper",
        },
      }}
      aria-labelledby="media-preview-title"
    >
      <DialogTitle
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <Typography variant="h6" id="media-preview-title">
          {fileName || "Media Preview"}
        </Typography>
        <IconButton onClick={onClose} aria-label="Close preview">
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent sx={{ display: "flex", justifyContent: "center", p: 2 }}>
        {renderMedia()}
      </DialogContent>
      <DialogActions sx={{ p: 2 }}>
        <Button
          variant="contained"
          startIcon={<DownloadIcon />}
          href={fileUrl}
          download={fileName || true}
          sx={{ mr: 1 }}
          aria-label="Download media"
        >
          Download
        </Button>
        <Button onClick={onClose} variant="outlined" aria-label="Close preview">
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default MediaPreviewModal;

