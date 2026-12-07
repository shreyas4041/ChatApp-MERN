import { useMemo } from "react";
import { useSelector } from "react-redux";

// The custom emoji usable in a chat: its workspace's, or all of mine elsewhere.
const useCustomEmojis = (conversation) => {
  const workspaces = useSelector((state) => state.workspaces.list);
  const workspaceId = conversation?.workspace || null;

  return useMemo(() => {
    const source = workspaceId ? workspaces.filter((w) => w._id === workspaceId) : workspaces;
    const byName = new Map();
    source.forEach((w) => (w.emojis || []).forEach((e) => byName.set(e.name, e)));
    return [...byName.values()];
  }, [workspaces, workspaceId]);
};

export default useCustomEmojis;
