import React from "react";
import { Avatar } from "../ui";

// Kept for older imports: thin wrapper around the shared Avatar.
const PresenceAvatar = ({ src, name, presence = "offline", size = 44, rawSrc }) => (
  <Avatar src={src} rawSrc={rawSrc} name={name} presence={presence} size={size} />
);

export default PresenceAvatar;
