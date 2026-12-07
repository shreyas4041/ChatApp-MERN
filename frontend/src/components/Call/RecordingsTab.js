import React, { useCallback, useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { Download, Film, HardDrive, Mail, Trash2 } from "lucide-react";
import api, { API_URL } from "../../api";
import { Button, Chip, EmptyState, IconButton, Spinner } from "../ui";

const BACKEND_ORIGIN = API_URL.replace(/\/api\/?$/, "");

const resolveUrl = (fileUrl) => {
  if (!fileUrl) return "";
  if (/^https?:\/\//i.test(fileUrl)) return fileUrl;
  return `${BACKEND_ORIGIN}${fileUrl}`;
};

const formatSize = (bytes = 0) => {
  if (!bytes) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const formatDuration = (seconds = 0) => {
  if (!seconds) return "";
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m ? `${m}m ${s}s` : `${s}s`;
};

const RecordingsTab = () => {
  const currentUser = useSelector((state) => state.auth.user);
  const [recordings, setRecordings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/recordings");
      setRecordings(Array.isArray(data) ? data : []);
    } catch {
      toast.error("Could not load recordings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleEmail = async (rec) => {
    setBusyId(`${rec._id}-email`);
    try {
      const { data } = await api.post(`/recordings/${rec._id}/email`);
      toast.success(data?.message || `Recording link sent to ${currentUser?.email || "your email"}!`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not send recording email.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (rec) => {
    if (!window.confirm(`Delete recording "${rec.title}"?`)) return;
    setBusyId(`${rec._id}-delete`);
    try {
      await api.delete(`/recordings/${rec._id}`);
      setRecordings((prev) => prev.filter((r) => r._id !== rec._id));
      toast.info("Recording deleted.");
    } catch {
      toast.error("Failed to delete recording.");
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <div className="grid place-items-center py-14 text-accent">
        <Spinner size={26} />
      </div>
    );
  }

  return (
    <div className="space-y-4 pt-3">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-elevated p-4">
        <div className="flex min-w-0 items-start gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent">
            <HardDrive size={20} />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-ink">Local Vynora Vault</p>
            <p className="mt-0.5 text-xs text-muted">
              Call and meeting recordings are saved privately on your server&apos;s local storage and can be played, downloaded, or emailed anytime.
            </p>
          </div>
        </div>
        <Chip>Local Storage</Chip>
      </div>

      {recordings.length === 0 ? (
        <EmptyState icon={<Film size={24} />} title="No recordings yet">
          Click Record during any 1:1 call or group meeting. Recordings are saved automatically to your local vault.
        </EmptyState>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {recordings.map((rec) => {
            const url = resolveUrl(rec.fileUrl);
            const meta = [
              rec.sourceType === "meeting" ? "Meeting" : "1:1 Call",
              formatDuration(rec.duration),
              formatSize(rec.fileSize),
              new Date(rec.createdAt).toLocaleDateString(undefined, {
                day: "numeric",
                month: "short",
                year: "numeric",
              }),
            ]
              .filter(Boolean)
              .join(" · ");

            return (
              <div
                key={rec._id}
                className="flex flex-col overflow-hidden rounded-2xl border border-line bg-elevated"
              >
                <video
                  src={url}
                  controls
                  preload="metadata"
                  className="aspect-video w-full bg-black object-contain"
                />
                <div className="flex flex-1 flex-col gap-3 p-4">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">{rec.title}</p>
                    <p className="mt-0.5 text-xs text-muted">{meta}</p>
                  </div>

                  <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        as="a"
                        href={url}
                        download={rec.fileName || "vynora-recording.webm"}
                        size="sm"
                        variant="outline"
                        startIcon={<Download size={14} />}
                      >
                        Download
                      </Button>
                      <Button
                        size="sm"
                        variant="soft"
                        loading={busyId === `${rec._id}-email`}
                        startIcon={<Mail size={14} />}
                        onClick={() => handleEmail(rec)}
                      >
                        Email link
                      </Button>
                    </div>
                    <IconButton
                      label="Delete recording"
                      onClick={() => handleDelete(rec)}
                      disabled={busyId === `${rec._id}-delete`}
                    >
                      <Trash2 size={16} />
                    </IconButton>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default RecordingsTab;
