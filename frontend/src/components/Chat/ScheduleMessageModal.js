import React, { useCallback, useEffect, useState } from "react";
import { useDispatch } from "react-redux";
import { Clock, Trash2 } from "lucide-react";
import { toast } from "react-toastify";
import {
  cancelScheduledMessage,
  createScheduledMessage,
  fetchScheduledMessages,
} from "../../redux/actions/chatActions";
import { Alert, Button, Input, Modal, Textarea } from "../ui";

const toLocalDatetimeInput = (date) => {
  const d = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return d.toISOString().slice(0, 16);
};

const ScheduleMessageModal = ({ open, onClose, conversationId, initialText = "", replyTo = null, onScheduled }) => {
  const dispatch = useDispatch();
  const [content, setContent] = useState(initialText);
  const [when, setWhen] = useState(() => toLocalDatetimeInput(new Date(Date.now() + 3600 * 1000)));
  const [pending, setPending] = useState([]);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadPending = useCallback(async () => {
    if (!conversationId) return;
    try {
      const data = await dispatch(fetchScheduledMessages(conversationId));
      setPending(data || []);
    } catch {
      /* ignore */
    }
  }, [conversationId, dispatch]);

  useEffect(() => {
    if (open) {
      setContent(initialText);
      setWhen(toLocalDatetimeInput(new Date(Date.now() + 3600 * 1000)));
      setError("");
      loadPending();
    }
  }, [open, conversationId, initialText, loadPending]);

  const setPreset = (minutes) => {
    setWhen(toLocalDatetimeInput(new Date(Date.now() + minutes * 60 * 1000)));
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!content.trim()) return setError("Message text is required.");
    setSubmitting(true);
    setError("");
    try {
      await dispatch(
        createScheduledMessage({
          conversationId,
          content: content.trim(),
          scheduledFor: new Date(when).toISOString(),
          replyTo: replyTo?._id,
        }),
      );
      toast.success("Message scheduled!");
      onScheduled?.();
      loadPending();
      setContent("");
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || "Could not schedule message.");
    } finally {
      setSubmitting(false);
    }
  };

  const cancelItem = async (id) => {
    await dispatch(cancelScheduledMessage(id));
    toast.info("Scheduled message cancelled.");
    loadPending();
  };

  return (
    <Modal open={open} onClose={onClose} title="Schedule message" size="sm">
      <form onSubmit={submit} className="flex flex-col gap-4">
        {error && <Alert>{error}</Alert>}
        <Textarea
          label="Message"
          rows={3}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Write the message to send later..."
        />
        <div>
          <Input
            label="Send at"
            type="datetime-local"
            value={when}
            onChange={(e) => setWhen(e.target.value)}
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Button type="button" size="sm" variant="soft" onClick={() => setPreset(10)}>
              In 10m
            </Button>
            <Button type="button" size="sm" variant="soft" onClick={() => setPreset(60)}>
              In 1h
            </Button>
            <Button type="button" size="sm" variant="soft" onClick={() => setPreset(60 * 24)}>
              Tomorrow
            </Button>
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting} startIcon={<Clock size={16} />}>
            Schedule
          </Button>
        </div>
      </form>

      {pending.length > 0 && (
        <div className="mt-6 border-t border-line pt-4">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">
            Scheduled in this chat ({pending.length})
          </p>
          <div className="space-y-2">
            {pending.map((item) => (
              <div
                key={item._id}
                className="flex items-center justify-between gap-2 rounded-xl bg-elevated px-3 py-2 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-ink">{item.content}</p>
                  <p className="text-muted">{new Date(item.scheduledFor).toLocaleString()}</p>
                </div>
                <button
                  type="button"
                  onClick={() => cancelItem(item._id)}
                  className="rounded-lg p-1.5 text-muted hover:text-danger"
                  aria-label="Cancel scheduled message"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </Modal>
  );
};

export default ScheduleMessageModal;
