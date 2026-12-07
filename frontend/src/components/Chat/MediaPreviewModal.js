import React from "react";
import { Download } from "lucide-react";
import { Button, Modal } from "../ui";

const MediaPreviewModal = ({ open, onClose, fileUrl, fileName, fileType, mimeType }) => {
  const renderMedia = () => {
    switch (fileType) {
      case "image":
      case "gif":
        return <img src={fileUrl} alt={fileName || "Media"} className="mx-auto max-h-[70dvh] max-w-full rounded-xl object-contain" />;
      case "video":
        return <video src={fileUrl} controls className="mx-auto max-h-[70dvh] max-w-full rounded-xl" />;
      case "audio":
        return <audio src={fileUrl} controls className="w-full" />;
      default:
        if (mimeType === "application/pdf") {
          return (
            <iframe
              src={fileUrl}
              title={fileName || "PDF preview"}
              className="h-[70dvh] w-full rounded-xl border border-line"
            />
          );
        }
        return (
          <p className="py-8 text-center text-muted">
            Preview not available for this file type. Use Download to open it.
          </p>
        );
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={fileName || "Preview"}
      size="xl"
      footer={
        <>
          <Button
            as="a"
            href={fileUrl}
            download={fileName || true}
            target="_blank"
            rel="noopener noreferrer"
            variant="soft"
            startIcon={<Download size={16} />}
          >
            Download
          </Button>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </>
      }
    >
      {renderMedia()}
    </Modal>
  );
};

export default MediaPreviewModal;
