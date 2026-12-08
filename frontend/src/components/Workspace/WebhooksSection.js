import React, { useEffect, useState } from "react";
import { useDispatch } from "react-redux";
import { toast } from "react-toastify";
import { Copy, Trash2, Webhook } from "lucide-react";
import { createWebhook, deleteWebhook, listWebhooks } from "../../redux/actions/workspaceActions";
import { API_URL } from "../../api";
import { Button, IconButton, Input } from "../ui";

// Incoming & outgoing webhooks: connect external bots or notify external URLs.
const WebhooksSection = ({ channelId }) => {
  const dispatch = useDispatch();
  const [hooks, setHooks] = useState([]);
  const [direction, setDirection] = useState("incoming");
  const [name, setName] = useState("");
  const [targetUrl, setTargetUrl] = useState("");
  const [url, setUrl] = useState("");
  const [secretShown, setSecretShown] = useState("");

  useEffect(() => {
    let alive = true;
    setUrl("");
    setSecretShown("");
    dispatch(listWebhooks(channelId)).then((data) => alive && data && setHooks(data));
    return () => {
      alive = false;
    };
  }, [channelId, dispatch]);

  const reload = async () => setHooks((await dispatch(listWebhooks(channelId))) || []);

  const create = async () => {
    const payload =
      direction === "outgoing"
        ? { name: name.trim(), direction: "outgoing", targetUrl: targetUrl.trim() }
        : { name: name.trim(), direction: "incoming" };
    const created = await dispatch(createWebhook(channelId, payload));
    if (!created) return;
    setUrl(created.path ? `${API_URL}${created.path}` : "");
    setSecretShown(created.secret || "");
    setName("");
    setTargetUrl("");
    reload();
  };

  const remove = async (id) => {
    await dispatch(deleteWebhook(channelId, id));
    setUrl("");
    setSecretShown("");
    reload();
  };

  return (
    <div className="mb-5 rounded-2xl border border-line bg-elevated/50 p-3.5">
      <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted">
        <Webhook size={13} /> Webhooks (Incoming & Outgoing)
      </p>
      {hooks.map((hook) => (
        <div key={hook._id} className="flex items-center gap-2 py-1">
          <span className="rounded bg-surface px-1.5 py-0.5 text-[10px] font-semibold uppercase text-muted">
            {hook.direction === "outgoing" ? "out" : "in"}
          </span>
          <span className="min-w-0 flex-1 truncate text-sm text-ink" title={hook.targetUrl || hook.name}>
            {hook.name}
            {hook.targetUrl ? ` · ${hook.targetUrl}` : ""}
          </span>
          <IconButton size="sm" label={`Delete webhook ${hook.name}`} onClick={() => remove(hook._id)}>
            <Trash2 size={15} />
          </IconButton>
        </div>
      ))}
      {(url || secretShown) && (
        <div className="my-2 rounded-xl bg-surface p-2.5">
          <p className="mb-1 text-xs text-muted">
            {url ? "Copy this URL now. It is shown only once." : "Copy this signing secret now (X-Vynora-Signature)."}
          </p>
          <p className="select-all break-all font-mono text-xs text-ink">{url || secretShown}</p>
          <Button
            size="sm"
            variant="soft"
            className="mt-2"
            startIcon={<Copy size={14} />}
            onClick={() =>
              navigator.clipboard
                ?.writeText(url || secretShown)
                .then(() => toast.success("Copied"))
                .catch(() => {})
            }
          >
            Copy
          </Button>
          {url && (
            <p className="mt-2 text-xs text-muted">
              Send a POST request with JSON like <code>{'{"text":"Build passed"}'}</code>.
            </p>
          )}
        </div>
      )}
      <div className="mt-2 flex gap-1.5 text-xs">
        {["incoming", "outgoing"].map((dir) => (
          <button
            key={dir}
            type="button"
            onClick={() => setDirection(dir)}
            className={`rounded-lg px-2.5 py-1 font-medium capitalize transition ${
              direction === dir ? "bg-accent text-white" : "bg-surface text-muted hover:text-ink"
            }`}
          >
            {dir}
          </button>
        ))}
      </div>
      <div className="mt-2 flex flex-col gap-2">
        <div className="flex gap-2">
          <Input
            aria-label="Webhook name"
            placeholder={direction === "outgoing" ? "e.g. Issue tracker" : "e.g. Build bot"}
            maxLength={40}
            wrapperClassName="flex-1"
            className="!h-9 text-sm"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Button
            size="sm"
            variant="soft"
            disabled={!name.trim() || (direction === "outgoing" && !targetUrl.trim())}
            onClick={create}
          >
            Add
          </Button>
        </div>
        {direction === "outgoing" && (
          <Input
            aria-label="Target URL"
            placeholder="https://example.com/hooks/vynora"
            className="!h-9 text-sm"
            value={targetUrl}
            onChange={(e) => setTargetUrl(e.target.value)}
          />
        )}
      </div>
    </div>
  );
};

export default WebhooksSection;
