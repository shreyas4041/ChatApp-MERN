import React, { useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { AlertCircle, RotateCw, X } from "lucide-react";
import { discardOutgoing, retryOutgoing } from "../../redux/actions/chatActions";
import { snippetOf } from "../../utils/chat";
import { cn } from "../ui";

const Pending = ({ item }) => {
  const dispatch = useDispatch();
  const failed = item.status === "failed";
  // A quick send never flashes a "sending" bubble.
  const [visible, setVisible] = useState(failed);
  useEffect(() => {
    if (failed) {
      setVisible(true);
      return undefined;
    }
    const timer = setTimeout(() => setVisible(true), 900);
    return () => clearTimeout(timer);
  }, [failed]);

  // Bring it into view, so a failure cannot go unnoticed below the fold.
  const ref = useRef(null);
  useEffect(() => {
    if (visible) ref.current?.scrollIntoView?.({ block: "nearest" });
  }, [visible, failed]);

  if (!visible) return null;

  return (
    <div ref={ref} className="mb-1.5 flex flex-col items-end">
      <div
        className={cn(
          "max-w-[84%] break-words rounded-[18px] rounded-br-[6px] bg-accent/60 px-3.5 py-2.5 text-[15px] text-on-accent sm:max-w-[64%]",
          failed && "!bg-danger/15 !text-ink",
        )}
      >
        {snippetOf(item.data)}
      </div>
      {failed ? (
        <p className="mt-1 flex items-center gap-2 text-xs text-danger" role="alert">
          <AlertCircle size={13} />
          {item.error}
          <button
            type="button"
            onClick={() => dispatch(retryOutgoing(item))}
            className="flex items-center gap-1 font-semibold underline"
          >
            <RotateCw size={12} /> Retry
          </button>
          <button
            type="button"
            aria-label="Discard message"
            onClick={() => dispatch(discardOutgoing(item.clientId))}
            className="text-muted hover:text-ink"
          >
            <X size={14} />
          </button>
        </p>
      ) : (
        <p className="mt-1 text-[11px] text-faint">Sending…</p>
      )}
    </div>
  );
};

// Messages of this chat (or thread) that the server has not confirmed yet.
const PendingMessages = ({ conversationId, threadRoot = null }) => {
  const outbox = useSelector((state) => state.chat.outbox);
  return (outbox || [])
    .filter((o) => o.data.conversationId === conversationId && (o.data.threadRoot || null) === threadRoot)
    .map((item) => <Pending key={item.clientId} item={item} />);
};

export default PendingMessages;
