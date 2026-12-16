import React, { useState } from "react";
import { useDispatch } from "react-redux";
import { Flag } from "lucide-react";
import { toast } from "react-toastify";
import { submitReport } from "../../redux/actions/userActions";
import { Alert, Button, Modal, Select, Textarea } from "../ui";

const REASONS = [
  { value: "spam", label: "Spam or unwanted messages" },
  { value: "harassment", label: "Harassment or bullying" },
  { value: "hate", label: "Hate speech or abusive content" },
  { value: "inappropriate", label: "Inappropriate content" },
  { value: "impersonation", label: "Impersonation or fake account" },
  { value: "scam", label: "Scam or fraud" },
  { value: "other", label: "Other" },
];

const ReportUserModal = ({ open, onClose, reportedUser, conversationId, message }) => {
  const dispatch = useDispatch();
  const [reason, setReason] = useState("spam");
  const [details, setDetails] = useState("");
  const [alsoBlocked, setAlsoBlocked] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    if (!reportedUser?._id) return;
    setSubmitting(true);
    setError("");
    try {
      const data = await dispatch(
        submitReport({
          reportedUserId: reportedUser._id,
          reason,
          details: details.trim(),
          conversationId,
          messageId: message?._id,
          alsoBlocked,
        }),
      );
      toast.success(data.message || "Report submitted.");
      setDetails("");
      setAlsoBlocked(false);
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || "Could not submit report.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Report @${reportedUser?.username || "user"}`}
      size="sm"
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        {error && <Alert>{error}</Alert>}
        {message && (
          <div className="rounded-xl border border-line bg-elevated px-3 py-2 text-xs text-muted">
            Reporting message:{" "}
            <span className="font-medium text-ink">
              {(message.content || message.fileName || `[${message.type}]`).slice(0, 120)}
            </span>
          </div>
        )}
        <Select label="Reason" value={reason} onChange={(e) => setReason(e.target.value)}>
          {REASONS.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </Select>
        <Textarea
          label="Additional details (optional)"
          rows={3}
          maxLength={1000}
          placeholder="Tell moderators what happened..."
          value={details}
          onChange={(e) => setDetails(e.target.value)}
        />
        <label className="flex cursor-pointer items-center gap-2.5 text-sm text-ink">
          <input
            type="checkbox"
            checked={alsoBlocked}
            onChange={(e) => setAlsoBlocked(e.target.checked)}
            className="h-4 w-4 rounded border-line text-accent"
          />
          Also block @{reportedUser?.username}
        </label>
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" tone="danger" loading={submitting} startIcon={<Flag size={15} />}>
            Submit report
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export default ReportUserModal;
