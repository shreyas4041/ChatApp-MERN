import React, { useEffect, useState } from "react";
import { useDispatch } from "react-redux";
import { toast } from "react-toastify";
import { Copy, Trash2, Webhook } from "lucide-react";
import { createWebhook, deleteWebhook, listWebhooks } from "../../redux/actions/workspaceActions";
import { API_URL } from "../../api";
import { Button, IconButton, Input } from "../ui";

// Incoming webhooks: other programs post into the channel with a secret URL.
const WebhooksSection = ({ channelId }) => {
  const dispatch = useDispatch();
  const [hooks, setHooks] = useState([]);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");

  useEffect(() => {
    let alive = true;
    setUrl("");
    dispatch(listWebhooks(channelId)).then((data) => alive && data && setHooks(data));
    return () => {
      alive = false;
    };
  }, [channelId, dispatch]);

  const reload = async () => setHooks((await dispatch(listWebhooks(channelId))) || []);

  const create = async () => {
    const created = await dispatch(createWebhook(channelId, name.trim()));
    if (!created) return;
    setUrl(`${API_URL}${created.path}`);
    setName("");
    reload();
  };

  const remove = async (id) => {
    await dispatch(deleteWebhook(channelId, id));
    setUrl("");
    reload();
  };

  return (
    <div className="mb-5 rounded-2xl border border-line bg-elevated/50 p-3.5">
      <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted">
        <Webhook size={13} /> Incoming webhooks
      </p>
      {hooks.map((hook) => (
        <div key={hook._id} className="flex items-center gap-2 py-1">
          <span className="min-w-0 flex-1 truncate text-sm text-ink">{hook.name}</span>
          <IconButton size="sm" label={`Delete webhook ${hook.name}`} onClick={() => remove(hook._id)}>
            <Trash2 size={15} />
          </IconButton>
        </div>
      ))}
      {url && (
        <div className="my-2 rounded-xl bg-surface p-2.5">
          <p className="mb-1 text-xs text-muted">Copy this URL now. It is shown only once.</p>
          <p className="select-all break-all font-mono text-xs text-ink">{url}</p>
          <Button
            size="sm"
            variant="soft"
            className="mt-2"
            startIcon={<Copy size={14} />}
            onClick={() =>
              navigator.clipboard
                ?.writeText(url)
                .then(() => toast.success("Webhook URL copied"))
                .catch(() => {})
            }
          >
            Copy
          </Button>
          <p className="mt-2 text-xs text-muted">
            Send a POST request with JSON like <code>{'{"text":"Build passed"}'}</code>.
          </p>
        </div>
      )}
      <div className="mt-2 flex gap-2">
        <Input
          aria-label="Webhook name"
          placeholder="e.g. Build bot"
          maxLength={40}
          wrapperClassName="flex-1"
          className="!h-9 text-sm"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Button size="sm" variant="soft" disabled={!name.trim()} onClick={create}>
          Add
        </Button>
      </div>
    </div>
  );
};

export default WebhooksSection;
