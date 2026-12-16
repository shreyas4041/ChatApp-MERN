const crypto = require("crypto");
const Meeting = require("../models/Meeting");
const rooms = require("./meetingRooms");
const { idOf } = require("../utils/conversationService");
const Conversation = require("../models/Conversation");
const {
  rollRecurringMeeting,
  recordJoin,
  closeAttendance,
  announceHuddle,
} = require("../services/meetingService");
const {
  MAX_CHAT_LENGTH,
  loadChatHistory,
  postChatMessage,
} = require("../services/meetingChatService");

const EARLY_JOIN_MS = 15 * 60 * 1000; // guests may join 15 min before the start
const ALLOWED_MEETING_REACTIONS = ["👍", "❤️", "😂", "👏", "🎉", "😮"];

const publicProfile = (user) => ({
  _id: idOf(user),
  username: user.username,
  avatar: user.avatar,
  firstName: user.firstName,
  lastName: user.lastName,
});

// One pen line: points are 0..1 so it looks the same on every screen size.
const cleanStroke = (data) => {
  const { points, color, width } = data || {};
  if (!Array.isArray(points) || points.length < 1 || points.length > 300) return null;
  const inRange = (n) => Number.isFinite(n) && n >= 0 && n <= 1;
  if (!points.every((p) => Array.isArray(p) && inRange(p[0]) && inRange(p[1]))) return null;
  if (!/^#[0-9a-fA-F]{6}$/.test(color)) return null;
  const size = Number(width);
  if (!Number.isFinite(size) || size < 1 || size > 40) return null;
  return { points: points.map((p) => [p[0], p[1]]), color, width: size };
};

const CODE_PATTERN = /^[a-z]{3}-[a-z]{4}-[a-z]{3}$/;
const cleanMedia = (media = {}) => ({
  muted: Boolean(media.muted),
  cameraOff: media.cameraOff !== false, // default: camera off until reported
  sharingScreen: Boolean(media.sharingScreen),
  handRaised: Boolean(media.handRaised),
});

const registerMeetingHandlers = (io, socket) => {
  const userId = socket.userId;
  let currentCode = null;
  let waitingCode = null;

  const notifyHostWaiting = async (code) => {
    const meeting = await Meeting.findOne({ code }).select("host");
    if (!meeting) return;
    const hostEntry = rooms.getRoom(code)?.get(idOf(meeting.host));
    const list = rooms.listWaiting(code);
    if (hostEntry) {
      io.to(hostEntry.socketId).emit("meeting:waiting-updated", { waiting: list });
    } else {
      io.to(idOf(meeting.host)).emit("meeting:waiting-updated", { waiting: list });
    }
  };

  const leave = async () => {
    if (waitingCode) {
      const wc = waitingCode;
      waitingCode = null;
      rooms.removeWaiting(wc, userId);
      notifyHostWaiting(wc).catch(() => {});
    }

    if (!currentCode) return;
    const code = currentCode;
    currentCode = null;

    const room = rooms.getRoom(code);
    if (!room || room.get(userId)?.socketId !== socket.id) {
      socket.leave(rooms.roomName(code));
      return;
    }

    const remaining = rooms.removeParticipant(code, userId);
    socket.leave(rooms.roomName(code));
    socket.to(rooms.roomName(code)).emit("meeting:participant-left", { userId });

    try {
      await closeAttendance(code, userId);
      const meeting = await Meeting.findOne({ code });
      if (remaining === 0 && meeting && meeting.status === "live") {
        // Repeating meetings move on once this occurrence has been held.
        const due = meeting.scheduledFor && meeting.scheduledFor.getTime() - Date.now() <= EARLY_JOIN_MS;
        if (due && (await rollRecurringMeeting(meeting))) {
          rooms.closeRoom(code);
        } else {
          meeting.status = meeting.scheduledFor ? "scheduled" : "ended";
          if (meeting.status === "ended") {
            meeting.endedAt = new Date();
            rooms.closeRoom(code);
          }
          await meeting.save();
        }
      }
      await announceHuddle(meeting);
    } catch (err) {
      console.error("meeting cleanup failed:", err.message);
    }
  };

  const requireHost = async (code) => {
    if (!code) return null;
    const meeting = await Meeting.findOne({ code });
    if (!meeting || idOf(meeting.host) !== userId) return null;
    return meeting;
  };

  socket.on("meeting:join", async (data = {}, ack) => {
    const reply = typeof ack === "function" ? ack : () => {};
    try {
      const code = typeof data.code === "string" ? data.code.toLowerCase() : "";
      if (!CODE_PATTERN.test(code)) return reply({ ok: false, error: "Invalid meeting code." });

      const meeting = await Meeting.findOne({ code });
      if (!meeting) return reply({ ok: false, error: "Meeting not found." });
      if (meeting.status === "cancelled") return reply({ ok: false, error: "This meeting was cancelled." });
      if (meeting.status === "ended") return reply({ ok: false, error: "This meeting has ended." });

      // A huddle belongs to its channel, so only members may join it.
      if (meeting.isHuddle && !(await Conversation.exists({ _id: meeting.conversation, members: userId }))) {
        return reply({ ok: false, error: "Only members of this channel can join the huddle." });
      }

      const isHost = idOf(meeting.host) === userId;
      if (
        !isHost &&
        meeting.scheduledFor &&
        meeting.scheduledFor.getTime() - Date.now() > EARLY_JOIN_MS
      ) {
        return reply({
          ok: false,
          error: `This meeting starts at ${meeting.scheduledFor.toLocaleString("en-GB", { timeZone: "UTC" })} UTC.`,
        });
      }

      if (currentCode && currentCode !== code) await leave();

      const existing = rooms.getRoom(code);
      const alreadyHere = existing?.get(userId);
      // Waiting room check for non-host participants.
      if (meeting.waitingRoomEnabled && !isHost && !alreadyHere && !rooms.isAdmitted(code, userId)) {
        waitingCode = code;
        rooms.addWaiting(code, userId, {
          socketId: socket.id,
          user: publicProfile(socket.user),
          media: cleanMedia(data.media),
        });
        await notifyHostWaiting(code);
        return reply({
          ok: true,
          waiting: true,
          you: publicProfile(socket.user),
          meeting: {
            code,
            title: meeting.title,
            host: meeting.host,
            scheduledFor: meeting.scheduledFor,
            waitingRoomEnabled: Boolean(meeting.waitingRoomEnabled),
            callType: meeting.callType || "video",
          },
        });
      }

      if (alreadyHere && alreadyHere.socketId !== socket.id) {
        io.to(alreadyHere.socketId).emit("meeting:replaced", { code });
        io.sockets.sockets.get(alreadyHere.socketId)?.leave(rooms.roomName(code));
        rooms.removeParticipant(code, userId);
        socket.to(rooms.roomName(code)).emit("meeting:participant-left", { userId });
      }

      rooms.removeWaiting(code, userId);
      waitingCode = null;

      const entry = { socketId: socket.id, user: publicProfile(socket.user), media: cleanMedia(data.media) };
      const others = rooms.listParticipants(code, userId);
      rooms.addParticipant(code, userId, entry);
      currentCode = code;
      socket.join(rooms.roomName(code));

      if (meeting.status === "scheduled") {
        meeting.status = "live";
        meeting.startedAt = meeting.startedAt || new Date();
        await meeting.save();
      }

      socket.to(rooms.roomName(code)).emit("meeting:participant-joined", {
        userId,
        user: entry.user,
        media: entry.media,
      });

      if (!alreadyHere) await recordJoin(meeting._id, socket.user);
      // Being let back in gives the chat back too.
      await Meeting.updateOne({ _id: meeting._id }, { $pull: { chatRemoved: userId } });
      await announceHuddle(meeting);

      reply({
        ok: true,
        whiteboard: rooms.getWhiteboard(code),
        polls: rooms.getPolls(code),
        breakouts: rooms.getBreakouts(code),
        waiting: false,
        you: entry.user,
        isHost,
        participants: others,
        waitingList: isHost ? rooms.listWaiting(code) : [],
        chatLog: await loadChatHistory(meeting),
        meeting: {
          code,
          title: meeting.title,
          host: meeting.host,
          scheduledFor: meeting.scheduledFor,
          waitingRoomEnabled: Boolean(meeting.waitingRoomEnabled),
          callType: meeting.callType || "video",
          conversation: meeting.conversation || null,
        },
      });
    } catch (err) {
      console.error("meeting:join failed:", err.message);
      reply({ ok: false, error: "Could not join the meeting." });
    }
  });

  socket.on("meeting:signal", (data = {}) => {
    if (!currentCode) return;
    const room = rooms.getRoom(currentCode);
    const target = room?.get(data.to);
    if (!room || !target || !room.has(userId) || !data.signal) return;
    io.to(target.socketId).emit("meeting:signal", { from: userId, signal: data.signal });
  });

  socket.on("meeting:media", (data = {}) => {
    if (!currentCode) return;
    const entry = rooms.getRoom(currentCode)?.get(userId);
    if (!entry) return;
    entry.media = cleanMedia(data);
    socket.to(rooms.roomName(currentCode)).emit("meeting:media", { userId, ...entry.media });
  });

  socket.on("meeting:raise-hand", (data = {}) => {
    if (!currentCode) return;
    const entry = rooms.getRoom(currentCode)?.get(userId);
    if (!entry) return;
    entry.media.handRaised = Boolean(data.raised);
    io.to(rooms.roomName(currentCode)).emit("meeting:media", { userId, ...entry.media });
  });

  socket.on("meeting:chat", async (data = {}) => {
    const code = currentCode;
    if (!code) return;
    const text = typeof data.text === "string" ? data.text.trim() : "";
    if (!text || text.length > MAX_CHAT_LENGTH) return;
    try {
      const meeting = await Meeting.findOne({ code });
      if (meeting) await postChatMessage(meeting, userId, text);
    } catch (err) {
      console.error("meeting:chat failed:", err.message);
    }
  });

  socket.on("meeting:reaction", (data = {}) => {
    if (!currentCode) return;
    const emoji = data.emoji;
    if (!ALLOWED_MEETING_REACTIONS.includes(emoji)) return;
    io.to(rooms.roomName(currentCode)).emit("meeting:reaction", {
      id: crypto.randomUUID(),
      userId,
      user: publicProfile(socket.user),
      emoji,
      timestamp: Date.now(),
    });
  });

  // ----- Host controls -----
  socket.on("meeting:toggle-waiting-room", async (data = {}) => {
    const meeting = await requireHost(currentCode);
    if (!meeting) return;
    meeting.waitingRoomEnabled = Boolean(data.enabled);
    await meeting.save();
    io.to(rooms.roomName(currentCode)).emit("meeting:settings-updated", {
      waitingRoomEnabled: meeting.waitingRoomEnabled,
    });
  });

  socket.on("meeting:admit", async (data = {}) => {
    const meeting = await requireHost(currentCode);
    if (!meeting || !data.userId) return;
    const guest = rooms.getWaitingEntry(currentCode, data.userId);
    rooms.markAdmitted(currentCode, data.userId);
    rooms.removeWaiting(currentCode, data.userId);
    if (guest) {
      io.to(guest.socketId).emit("meeting:admitted", { code: currentCode });
    }
    await notifyHostWaiting(currentCode);
  });

  socket.on("meeting:reject", async (data = {}) => {
    const meeting = await requireHost(currentCode);
    if (!meeting || !data.userId) return;
    const guest = rooms.getWaitingEntry(currentCode, data.userId);
    rooms.removeWaiting(currentCode, data.userId);
    if (guest) {
      await Meeting.updateOne({ _id: meeting._id }, { $addToSet: { chatRemoved: data.userId } });
      io.to(guest.socketId).emit("meeting:rejected", { code: currentCode });
    }
    await notifyHostWaiting(currentCode);
  });

  socket.on("meeting:mute-all", async () => {
    const meeting = await requireHost(currentCode);
    if (!meeting) return;
    const room = rooms.getRoom(currentCode);
    if (!room) return;
    for (const [uid, entry] of room.entries()) {
      if (uid === userId) continue;
      entry.media.muted = true;
      io.to(entry.socketId).emit("meeting:force-mute", { by: userId });
      io.to(rooms.roomName(currentCode)).emit("meeting:media", { userId: uid, ...entry.media });
    }
  });

  socket.on("meeting:mute-participant", async (data = {}) => {
    const meeting = await requireHost(currentCode);
    if (!meeting || !data.userId || data.userId === userId) return;
    const entry = rooms.getRoom(currentCode)?.get(data.userId);
    if (!entry) return;
    entry.media.muted = true;
    io.to(entry.socketId).emit("meeting:force-mute", { by: userId });
    io.to(rooms.roomName(currentCode)).emit("meeting:media", { userId: data.userId, ...entry.media });
  });

  socket.on("meeting:kick", async (data = {}) => {
    const meeting = await requireHost(currentCode);
    if (!meeting || !data.userId || data.userId === userId) return;
    const entry = rooms.getRoom(currentCode)?.get(data.userId);
    if (!entry) return;
    await Meeting.updateOne({ _id: meeting._id }, { $addToSet: { chatRemoved: data.userId } });
    io.to(entry.socketId).emit("meeting:kicked", { code: currentCode });
    io.sockets.sockets.get(entry.socketId)?.leave(rooms.roomName(currentCode));
    rooms.removeParticipant(currentCode, data.userId);
    io.to(rooms.roomName(currentCode)).emit("meeting:participant-left", { userId: data.userId });
    await closeAttendance(currentCode, data.userId);
  });

  // ----- Shared whiteboard -----
  socket.on("meeting:board-stroke", (data) => {
    if (!currentCode) return;
    const stroke = cleanStroke(data);
    if (!stroke) return;
    rooms.appendStroke(currentCode, stroke);
    socket.to(rooms.roomName(currentCode)).emit("meeting:board-stroke", stroke);
  });

  socket.on("meeting:board-clear", () => {
    if (!currentCode) return;
    rooms.clearWhiteboard(currentCode);
    io.to(rooms.roomName(currentCode)).emit("meeting:board-clear");
  });

  // ----- Live in-meeting polls -----
  socket.on("meeting:poll-create", (data = {}) => {
    if (!currentCode) return;
    const question = typeof data.question === "string" ? data.question.trim().slice(0, 200) : "";
    const options = Array.isArray(data.options)
      ? data.options.map((o) => String(o || "").trim().slice(0, 100)).filter(Boolean).slice(0, 6)
      : [];
    if (!question || options.length < 2) return;
    const poll = {
      id: crypto.randomUUID(),
      question,
      options: options.map((text) => ({ text, votes: [] })),
      createdBy: socket.user?.username || "Member",
      createdAt: Date.now(),
    };
    const next = rooms.addPoll(currentCode, poll);
    io.to(rooms.roomName(currentCode)).emit("meeting:polls", { polls: next });
  });

  socket.on("meeting:poll-vote", (data = {}) => {
    if (!currentCode) return;
    const { pollId, optionIndex } = data;
    if (typeof pollId !== "string" || !Number.isInteger(optionIndex)) return;
    const next = rooms.votePoll(currentCode, pollId, optionIndex, userId);
    if (next) io.to(rooms.roomName(currentCode)).emit("meeting:polls", { polls: next });
  });

  // ----- Breakout rooms -----
  socket.on("meeting:breakout-create", async (data = {}) => {
    const meeting = await requireHost(currentCode);
    if (!meeting) return;
    const count = Math.min(6, Math.max(2, Number(data.count) || 2));
    const names = Array.isArray(data.names) && data.names.length >= 2
      ? data.names.slice(0, 6).map((n) => String(n).trim().slice(0, 40) || "Room")
      : Array.from({ length: count }, (_, i) => `Breakout ${i + 1}`);
    const list = rooms.createBreakouts(currentCode, names);
    io.to(rooms.roomName(currentCode)).emit("meeting:breakouts", { breakouts: list });
  });

  socket.on("meeting:breakout-join", (data = {}) => {
    if (!currentCode) return;
    const list = rooms.joinBreakout(currentCode, data.roomId || null, userId);
    io.to(rooms.roomName(currentCode)).emit("meeting:breakouts", { breakouts: list });
  });

  socket.on("meeting:breakout-close", async () => {
    const meeting = await requireHost(currentCode);
    if (!meeting) return;
    const list = rooms.closeBreakouts(currentCode);
    io.to(rooms.roomName(currentCode)).emit("meeting:breakouts", { breakouts: list });
  });

  socket.on("meeting:leave", () => leave());

  return { onDisconnect: () => leave() };
};

module.exports = { registerMeetingHandlers };
