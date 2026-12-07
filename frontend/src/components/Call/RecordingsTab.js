import React, { useCallback, useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import {
  Cloud,
  CloudOff,
  Download,
  ExternalLink,
  Film,
  Mail,
  Trash2,
  UploadCloud,
} from "lucide-react";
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
  const [driveStatus, setDriveStatus] = useState({ configured: false, connected: false, email: null });
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [recRes, driveRes] = await Promise.all([
        api.get("/recordings"),
        api.get("/recordings/drive/status"),
      ]);
      setRecordings(Array.isArray(recRes.data) ? recRes.data : []);
      setDriveStatus(driveRes.data || { configured: false, connected: false, email: null });
    } catch {
      toast.error("Could not load recordings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleConnectDrive = async () => {
    try {
      const { data } = await api.get("/recordings/drive/auth-url");
      if (data?.url) window.location.assign(data.url);
    } catch (err) {
      toast.error(err.response?.data?.message || "Google Drive integration is not configured.");
    }
  };

  const handleDisconnectDrive = async () => {
    try {
      await api.delete("/recordings/drive/disconnect");
      setDriveStatus((s) => ({ ...s, connected: false, email: null }));
      toast.info("Google Drive disconnected.");
    } catch {
      toast.error("Failed to disconnect Google Drive.");
    }
  };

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

  const handleSaveToDrive = async (rec) => {
    setBusyId(`${rec._id}-drive`);
    try {
      const { data } = await api.post(`/recordings/${rec._id}/drive`);
      setRecordings((prev) => prev.map((r) => (r._id === rec._id ? data : r)));
      toast.success("Saved to Google Drive (Vynora Recordings folder)!");
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not upload to Google Drive.");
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
      {/* Google Drive & Vault storage status card */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-elevated p-4">
        <div className="flex min-w-0 items-start gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent">
            {driveStatus.connected ? <Cloud size={20} /> : <CloudOff size={20} />}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-ink">
              {driveStatus.connected
                ? `Synced to Google Drive (${driveStatus.email || currentUser?.email})`
                : "Personal Vynora Vault & Google Drive"}
            </p>
            <p className="mt-0.5 text-xs text-muted">
              {driveStatus.connected
                ? 'Stopped recordings auto-save to your "Vynora Recordings" Google Drive folder and your private vault.'
                : driveStatus.configured
                  ? `Connect ${currentUser?.email || "your Google account"} to back up call & meeting recordings directly to Drive.`
                  : "Recordings stay private in your Vynora Vault and can be emailed or downloaded anytime. Set GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET on the server to sync directly to users' Google Drive."}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {driveStatus.connected ? (
            <Button size="sm" variant="outline" onClick={handleDisconnectDrive}>
              Disconnect Drive
            </Button>
          ) : driveStatus.configured ? (
            <Button size="sm" variant="primary" startIcon={<Cloud size={15} />} onClick={handleConnectDrive}>
              Connect Google Drive
            </Button>
          ) : (
            <Chip>Vault Active</Chip>
          )}
        </div>
      </div>

      {recordings.length === 0 ? (
        <EmptyState icon={<Film size={24} />} title="No recordings yet">
          Click Record during any 1:1 call or group meeting. Recordings are saved automatically to your private vault.
        </EmptyState>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {recordings.map((rec) => {
            const url = resolveUrl(rec.fileUrl);
            const meta = [
              rec.sourceType === "meeting" ? "Meeting" : "1:1 Call",
              formatDuration(rec.duration),
              formatSize(rec.fileSize),
              new Date(rec.createdAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }),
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
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">{rec.title}</p>
                      <p className="mt-0.5 text-xs text-muted">{meta}</p>
                    </div>
                    {rec.driveWebViewLink && (
                      <a
                        href={rec.driveWebViewLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-500 hover:bg-emerald-500/25"
                      >
                        Drive <ExternalLink size={11} />
                      </a>
                    )}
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
                      {driveStatus.connected && !rec.driveFileId && (
                        <Button
                          size="sm"
                          variant="soft"
                          loading={busyId === `${rec._id}-drive`}
                          startIcon={<UploadCloud size={14} />}
                          onClick={() => handleSaveToDrive(rec)}
                        >
                          Save to Drive
                        </Button>
                      )}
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
