import React from "react";
import { useDispatch, useSelector } from "react-redux";
import { Check } from "lucide-react";
import { setConversationWallpaper } from "../../redux/actions/chatActions";
import { updateChatPreferences } from "../../redux/actions/userActions";
import { Button, Modal, cn } from "../ui";

export const WALLPAPERS = ["default", "dots", "grid", "lines", "dawn", "ocean", "forest", "dusk"];

const WALLPAPER_LABELS = {
  default: "None",
  dots: "Dot Grid",
};

const WallpaperModal = ({ open, onClose, conversation }) => {
  const dispatch = useDispatch();
  const mine = useSelector((state) => state.auth.user?.chatWallpaper) || "dots";
  const current = conversation.wallpaper || mine;

  return (
    <Modal open={open} onClose={onClose} title="Chat wallpaper" size="sm" mobileFull={false}>
      <div className="grid grid-cols-4 gap-3">
        {WALLPAPERS.map((name) => (
          <button
            key={name}
            type="button"
            aria-label={`${name} wallpaper`}
            aria-pressed={current === name}
            onClick={() => dispatch(setConversationWallpaper(conversation._id, name))}
            className={cn(
              "relative flex h-20 items-end justify-center rounded-2xl border-2 bg-canvas pb-1 text-[11px] capitalize text-muted",
              `wallpaper-${name}`,
              current === name ? "border-accent" : "border-line",
            )}
          >
            {current === name && <Check size={18} className="absolute right-1 top-1 text-accent" />}
            {WALLPAPER_LABELS[name] || name}
          </button>
        ))}
      </div>
      <Button
        fullWidth
        variant="outline"
        className="mt-4"
        onClick={async () => {
          await dispatch(updateChatPreferences({ chatWallpaper: current }));
          // Drop the per-chat choice so this chat follows the default again.
          dispatch(setConversationWallpaper(conversation._id, ""));
        }}
      >
        Use for all my chats
      </Button>
    </Modal>
  );
};

export default WallpaperModal;
