import React from "react";
import Picker, { EmojiStyle, Theme } from "emoji-picker-react";
import { useSelector } from "react-redux";
import { fileUrlOf } from "../../utils/chat";

// Emoji grid with the workspace's custom emoji. `onPick` gets "😀" or ":name:".
const EmojiPicker = ({ onPick, customEmojis = [], height = 320 }) => {
  const mode = useSelector((state) => state.theme.mode);
  return (
    <Picker
      onEmojiClick={(data) => onPick(data.isCustom ? `:${data.emoji}:` : data.emoji)}
      customEmojis={customEmojis.map((e) => ({ id: e.name, names: [e.name], imgUrl: fileUrlOf(e.url) }))}
      theme={mode === "dark" ? Theme.DARK : Theme.LIGHT}
      emojiStyle={EmojiStyle.NATIVE}
      skinTonesDisabled
      lazyLoadEmojis
      previewConfig={{ showPreview: false }}
      height={height}
      width="100%"
    />
  );
};

export default EmojiPicker;
