// In a meeting every browser sends its video separately to each other person,
// so every copy has to get smaller as the room grows or an ordinary internet
// connection can't keep up.
const TIERS = [
  { peers: 2, maxBitrate: 1500000, scaleResolutionDownBy: 1, maxFramerate: 30 },
  { peers: 5, maxBitrate: 600000, scaleResolutionDownBy: 1.5, maxFramerate: 24 },
  { peers: 9, maxBitrate: 250000, scaleResolutionDownBy: 2, maxFramerate: 20 },
  { peers: 15, maxBitrate: 150000, scaleResolutionDownBy: 3, maxFramerate: 15 },
  { peers: Infinity, maxBitrate: 80000, scaleResolutionDownBy: 4, maxFramerate: 12 },
];

// `peerCount` is the number of other people in the room.
export const videoLimits = (peerCount, sharingScreen = false) => {
  const { peers, ...limits } = TIERS.find((tier) => peerCount <= tier.peers);
  if (!sharingScreen) return limits;
  // A shared screen has to stay readable: full size, fewer frames.
  return { maxBitrate: limits.maxBitrate * 2, scaleResolutionDownBy: 1, maxFramerate: 10 };
};

export const applyVideoLimits = async (sender, peerCount, sharingScreen) => {
  const params = sender?.getParameters?.();
  // There are no encodings until the connection has been negotiated.
  if (!params?.encodings?.length) return;
  Object.assign(params.encodings[0], videoLimits(peerCount, sharingScreen));
  await sender.setParameters(params);
};
