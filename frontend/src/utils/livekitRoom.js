import { Room, RoomEvent, Track } from "livekit-client";

/**
 * Connects to a LiveKit SFU room when configured on the backend,
 * mapping remote tracks by userId (LiveKit identity) into MediaStreams.
 */
export async function connectSfuRoom({
  url,
  token,
  localAudioTrack,
  localVideoTrack,
  onRemoteStream,
  onRemoteRemoved,
}) {
  const room = new Room({
    adaptiveStream: true,
    dynacast: true,
  });

  const remoteStreams = new Map();

  const rebuildStream = (identity) => {
    const entry = remoteStreams.get(identity);
    if (!entry) return;
    const tracks = [entry.audio, entry.video].filter(Boolean);
    onRemoteStream?.(identity, tracks.length ? new MediaStream(tracks) : null);
  };

  room.on(RoomEvent.TrackSubscribed, (track, _pub, participant) => {
    const id = participant.identity;
    if (!remoteStreams.has(id)) remoteStreams.set(id, { audio: null, video: null });
    const entry = remoteStreams.get(id);
    if (track.kind === Track.Kind.Audio) entry.audio = track.mediaStreamTrack;
    if (track.kind === Track.Kind.Video) entry.video = track.mediaStreamTrack;
    rebuildStream(id);
  });

  room.on(RoomEvent.TrackUnsubscribed, (track, _pub, participant) => {
    const id = participant.identity;
    const entry = remoteStreams.get(id);
    if (!entry) return;
    if (track.kind === Track.Kind.Audio && entry.audio === track.mediaStreamTrack) entry.audio = null;
    if (track.kind === Track.Kind.Video && entry.video === track.mediaStreamTrack) entry.video = null;
    rebuildStream(id);
  });

  room.on(RoomEvent.ParticipantDisconnected, (participant) => {
    remoteStreams.delete(participant.identity);
    onRemoteRemoved?.(participant.identity);
  });

  await room.connect(url, token);

  let audioPub = null;
  let videoPub = null;
  if (localAudioTrack) {
    audioPub = await room.localParticipant.publishTrack(localAudioTrack, {
      source: Track.Source.Microphone,
    });
  }
  if (localVideoTrack) {
    videoPub = await room.localParticipant.publishTrack(localVideoTrack, {
      source: Track.Source.Camera,
    });
  }

  const replaceTrack = async (kind, nextTrack) => {
    if (!nextTrack) return;
    if (kind === "audio") {
      if (audioPub?.track) {
        await audioPub.track.replaceTrack(nextTrack);
      } else {
        audioPub = await room.localParticipant.publishTrack(nextTrack, {
          source: Track.Source.Microphone,
        });
      }
      return;
    }
    if (videoPub?.track) {
      await videoPub.track.replaceTrack(nextTrack);
    } else {
      videoPub = await room.localParticipant.publishTrack(nextTrack, {
        source: Track.Source.Camera,
      });
    }
  };

  const disconnect = () => {
    remoteStreams.clear();
    room.disconnect().catch(() => { });
  };

  return { room, replaceTrack, disconnect };
}
