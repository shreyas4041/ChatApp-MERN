const crypto = require("crypto");
const Meeting = require("../models/Meeting");
const Conversation = require("../models/Conversation");
const User = require("../models/User");
const { notifyMany, notify, cancelScheduledNotifications } = require("../services/notificationService");
const { getIo, emitToUsers } = require("../socketSetup");
const rooms = require("../socket/meetingRooms");
const { endUserCallForEscalation } = require("../socket/callHandlers");
const { SENDER_FIELDS, idOf, isMember } = require("../utils/conversationService");
const { isValidObjectId, isNonEmptyString } = require("../utils/validation");

const REMINDER_LEAD_MS = 10 * 60 * 1000; // remind 10 minutes before
const MAX_INVITEES = 20;
const LETTERS = "abcdefghijkmnopqrstuvwxyz"; // no "l": easy to misread

const randomLetters = (n) =>
  Array.from({ length: n }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join("");

const generateCode = async () => {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const code = `${randomLetters(3)}-${randomLetters(4)}-${randomLetters(3)}`;
    if (!(await Meeting.exists({ code }))) return code;
  }
  throw new Error("Could not generate a meeting code");
};

const CODE_PATTERN = /^[a-z]{3}-[a-z]{4}-[a-z]{3}$/;
// Accept the code with or without dashes / in any case ("KQFMZDWRTA").
const normalizeCode = (raw) => {
  if (typeof raw !== "string") return null;
  const letters = raw.toLowerCase().replace(/[^a-z]/g, "");
  if (letters.length !== 10) return null;
  const code = `${letters.slice(0, 3)}-${letters.slice(3, 7)}-${letters.slice(7)}`;
  return CODE_PATTERN.test(code) ? code : null;
};

const populateMeeting = (query) =>
  query.populate("host", SENDER_FIELDS).populate("invitees", SENDER_FIELDS);

const serialize = (meeting, viewerId) => ({
  _id: meeting._id,
  code: meeting.code,
  title: meeting.title,
  status: meeting.status,
  scheduledFor: meeting.scheduledFor,
  startedAt: meeting.startedAt,
  endedAt: meeting.endedAt,
  host: meeting.host,
  invitees: meeting.invitees,
  isHost: idOf(meeting.host) === idOf(viewerId),
  participantCount: rooms.roomSize(meeting.code),
});

const reminderJobId = (meetingId, userId) => `meeting-reminder-${meetingId}-${userId}`;

const scheduleReminders = async (meeting, hostUsername) => {
  if (!meeting.scheduledFor) return;
  const delay = meeting.scheduledFor.getTime() - REMINDER_LEAD_MS - Date.now();
  if (delay <= 0) return;

  const recipients = [meeting.host, ...meeting.invitees].map(idOf);
  await Promise.all(
    recipients.map((recipient) =>
      notify(
        {
          recipient,
          type: "meetingReminder",
          content: `"${meeting.title}" starts in 10 minutes${
            recipient === idOf(meeting.host) ? "" : ` (hosted by ${hostUsername})`
          }.`,
          relatedEntity: meeting._id,
          relatedUser: meeting.host,
        },
        { delay, jobId: reminderJobId(meeting._id, recipient) },
      ),
    ),
  );
};

const cancelReminders = (meeting) =>
  cancelScheduledNotifications(
    [meeting.host, ...meeting.invitees].map((u) => reminderJobId(meeting._id, idOf(u))),
  );

// POST /api/meetings  { title?, scheduledFor?, inviteeIds? }
exports.createMeeting = async (req, res) => {
  const { title, scheduledFor, inviteeIds = [] } = req.body || {};

  if (title !== undefined && typeof title !== "string") {
    return res.status(400).json({ message: "Invalid title" });
  }
  const cleanTitle = (title || "").trim().slice(0, 80) || `${req.user.username}'s meeting`;

  let when = null;
  if (scheduledFor) {
    when = new Date(scheduledFor);
    if (Number.isNaN(when.getTime())) {
      return res.status(400).json({ message: "Invalid date" });
    }
    if (when.getTime() < Date.now() - 60 * 1000) {
      return res.status(400).json({ message: "Pick a time in the future" });
    }
    if (when.getTime() > Date.now() + 365 * 24 * 3600 * 1000) {
      return res.status(400).json({ message: "Meetings can be scheduled up to a year ahead" });
    }
  }

  if (!Array.isArray(inviteeIds) || inviteeIds.length > MAX_INVITEES || !inviteeIds.every(isValidObjectId)) {
    return res.status(400).json({ message: "Invalid invitees" });
  }
  const uniqueInvitees = [...new Set(inviteeIds.map(String))].filter((id) => id !== idOf(req.user._id));
  if (uniqueInvitees.length && (await User.countDocuments({ _id: { $in: uniqueInvitees } })) !== uniqueInvitees.length) {
    return res.status(400).json({ message: "One or more invitees do not exist" });
  }

  const meeting = await Meeting.create({
    code: await generateCode(),
    title: cleanTitle,
    host: req.user._id,
    invitees: uniqueInvitees,
    scheduledFor: when,
    waitingRoomEnabled: Boolean(req.body?.waitingRoomEnabled),
  });

  const full = await populateMeeting(Meeting.findById(meeting._id));

  const whenText = when ? ` on ${when.toUTCString().replace(" GMT", " UTC")}` : " (starting now)";
  await notifyMany(
    uniqueInvitees.map((recipient) => ({
      recipient,
      type: "meetingInvite",
      content: `${req.user.username} invited you to "${cleanTitle}"${whenText}.`,
      relatedEntity: meeting._id,
      relatedUser: req.user._id,
    })),
  );
  await scheduleReminders(full, req.user.username);

  res.status(201).json(serialize(full, req.user._id));
};

// GET /api/meetings?scope=upcoming|past
exports.listMeetings = async (req, res) => {
  const userId = req.user._id;
  const past = req.query.scope === "past";

  const query = { $or: [{ host: userId }, { invitees: userId }] };
  if (past) {
    query.status = { $in: ["ended", "cancelled"] };
  } else {
    query.status = { $in: ["scheduled", "live"] };
  }

  const meetings = await populateMeeting(
    Meeting.find(query)
      // upcoming: soonest first; past: most recent first
      .sort(past ? { endedAt: -1, createdAt: -1 } : { scheduledFor: 1, createdAt: -1 })
      .limit(50),
  );
  res.json(meetings.map((m) => serialize(m, userId)));
};

// GET /api/meetings/:code  (anyone logged in who has the code)
exports.getMeeting = async (req, res) => {
  const code = normalizeCode(req.params.code);
  if (!code) return res.status(400).json({ message: "That doesn't look like a meeting code" });

  const meeting = await populateMeeting(Meeting.findOne({ code }));
  if (!meeting) return res.status(404).json({ message: "Meeting not found" });
  res.json(serialize(meeting, req.user._id));
};

// DELETE /api/meetings/:code  (host cancels a meeting)
exports.cancelMeeting = async (req, res) => {
  const code = normalizeCode(req.params.code);
  if (!code) return res.status(400).json({ message: "Invalid meeting code" });

  const meeting = await populateMeeting(Meeting.findOne({ code }));
  if (!meeting) return res.status(404).json({ message: "Meeting not found" });
  if (idOf(meeting.host) !== idOf(req.user._id)) {
    return res.status(403).json({ message: "Only the host can cancel this meeting" });
  }
  if (["ended", "cancelled"].includes(meeting.status)) {
    return res.status(400).json({ message: "This meeting is already over" });
  }

  meeting.status = "cancelled";
  meeting.endedAt = new Date();
  await meeting.save();

  await cancelReminders(meeting);
  await notifyMany(
    meeting.invitees.map((invitee) => ({
      recipient: invitee._id,
      type: "meetingCancelled",
      content: `${req.user.username} cancelled "${meeting.title}".`,
      relatedEntity: meeting._id,
      relatedUser: req.user._id,
    })),
  );

  getIo().to(rooms.roomName(code)).emit("meeting:ended", { code, reason: "cancelled" });
  getIo().in(rooms.roomName(code)).socketsLeave(rooms.roomName(code));
  rooms.closeRoom(code);

  res.json({ message: "Meeting cancelled", code });
};

// POST /api/meetings/:code/end  (host ends it for everyone)
exports.endMeeting = async (req, res) => {
  const code = normalizeCode(req.params.code);
  if (!code) return res.status(400).json({ message: "Invalid meeting code" });

  const meeting = await Meeting.findOne({ code });
  if (!meeting) return res.status(404).json({ message: "Meeting not found" });
  if (idOf(meeting.host) !== idOf(req.user._id)) {
    return res.status(403).json({ message: "Only the host can end the meeting" });
  }
  if (["ended", "cancelled"].includes(meeting.status)) {
    return res.status(400).json({ message: "This meeting is already over" });
  }

  meeting.status = "ended";
  meeting.endedAt = new Date();
  await meeting.save();

  getIo().to(rooms.roomName(code)).emit("meeting:ended", { code, reason: "ended-by-host" });
  getIo().in(rooms.roomName(code)).socketsLeave(rooms.roomName(code));
  rooms.closeRoom(code);

  res.json({ message: "Meeting ended", code });
};

// POST /api/meetings/group/:conversationId  { callType?: "audio" | "video" }
// Starts (or joins) an active group call for a group conversation.
exports.startOrJoinGroupCall = async (req, res) => {
  const { conversationId } = req.params;
  if (!isValidObjectId(conversationId)) {
    return res.status(400).json({ message: "Invalid conversation ID" });
  }
  const conversation = await Conversation.findById(conversationId);
  if (!conversation || !conversation.isGroupChat) {
    return res.status(404).json({ message: "Group conversation not found" });
  }
  if (!isMember(conversation, req.user._id)) {
    return res.status(403).json({ message: "You are not a member of this group" });
  }

  const callType = req.body?.callType === "audio" ? "audio" : "video";
  let meeting = await Meeting.findOne({
    conversation: conversation._id,
    status: { $in: ["scheduled", "live"] },
  });

  let created = false;
  if (!meeting) {
    meeting = await Meeting.create({
      code: await generateCode(),
      title: `${conversation.name || "Group"} call`,
      host: req.user._id,
      invitees: conversation.members.filter((m) => idOf(m) !== idOf(req.user._id)),
      conversation: conversation._id,
      callType,
      status: "live",
      startedAt: new Date(),
    });
    created = true;
  }

  const full = await populateMeeting(Meeting.findById(meeting._id));
  const payload = {
    ...serialize(full, req.user._id),
    conversationId: conversation._id,
    conversationName: conversation.name,
    callType: full.callType || callType,
    caller: {
      _id: req.user._id,
      username: req.user.username,
      avatar: req.user.avatar,
      firstName: req.user.firstName,
      lastName: req.user.lastName,
    },
  };

  if (created) {
    const others = conversation.members.filter((m) => idOf(m) !== idOf(req.user._id));
    emitToUsers(others, "groupCallStarted", payload);
    await notifyMany(
      others.map((recipient) => ({
        recipient,
        type: "groupCallStarted",
        content: `${req.user.username} started a ${callType} call in "${conversation.name}".`,
        relatedEntity: conversation._id,
        relatedUser: req.user._id,
      })),
    );
  }

  res.status(created ? 201 : 200).json(payload);
};

// GET /api/meetings/group/:conversationId/active
exports.getActiveGroupCall = async (req, res) => {
  const { conversationId } = req.params;
  if (!isValidObjectId(conversationId)) {
    return res.status(400).json({ message: "Invalid conversation ID" });
  }
  const conversation = await Conversation.findById(conversationId).select("members isGroupChat");
  if (!conversation || !isMember(conversation, req.user._id)) {
    return res.status(403).json({ message: "Not a member of this group" });
  }
  const meeting = await populateMeeting(
    Meeting.findOne({
      conversation: conversation._id,
      status: { $in: ["scheduled", "live"] },
    }),
  );
  if (!meeting) return res.json(null);
  res.json(serialize(meeting, req.user._id));
};

// POST /api/meetings/escalate  { peerId?, inviteeIds: string[], callType?, title? }
// Upgrades an active 1:1 call into a multi-party live meeting room and rings invitees.
exports.escalateCallToMeeting = async (req, res) => {
  const { peerId, inviteeIds = [], callType = "video", title } = req.body || {};
  if (!Array.isArray(inviteeIds) || !inviteeIds.every(isValidObjectId)) {
    return res.status(400).json({ message: "Valid invitees are required." });
  }
  const myId = idOf(req.user._id);
  const currentParticipants = [myId, ...(peerId && isValidObjectId(peerId) ? [String(peerId)] : [])];
  const uniqueInvitees = [...new Set([...currentParticipants, ...inviteeIds.map(String)])].filter(
    (id) => id !== myId,
  );

  if (uniqueInvitees.length === 0) {
    return res.status(400).json({ message: "Pick at least one person to add." });
  }
  const validCount = await User.countDocuments({ _id: { $in: uniqueInvitees } });
  if (validCount !== uniqueInvitees.length) {
    return res.status(404).json({ message: "One or more users were not found." });
  }

  const meeting = await Meeting.create({
    code: await generateCode(),
    title:
      typeof title === "string" && title.trim()
        ? title.trim().slice(0, 80)
        : `${req.user.username}'s group call`,
    host: req.user._id,
    invitees: uniqueInvitees,
    callType: callType === "audio" ? "audio" : "video",
    waitingRoomEnabled: false,
    status: "live",
    startedAt: new Date(),
  });

  // Cleanly end the 1:1 call record so neither participant stays marked busy.
  endUserCallForEscalation(myId);
  if (peerId) endUserCallForEscalation(peerId);

  const payload = {
    code: meeting.code,
    title: meeting.title,
    callType: meeting.callType,
    host: {
      _id: req.user._id,
      username: req.user.username,
      avatar: req.user.avatar,
      firstName: req.user.firstName,
      lastName: req.user.lastName,
    },
  };

  // Existing peer moves seamlessly into the group call room.
  if (peerId && isValidObjectId(peerId)) {
    emitToUsers([peerId], "callEscalated", payload);
  }

  // Newly added participants get a live group call invite alert + notification.
  const newlyAdded = uniqueInvitees.filter((id) => id !== String(peerId));
  if (newlyAdded.length) {
    emitToUsers(newlyAdded, "groupCallStarted", {
      ...payload,
      conversationName: meeting.title,
      caller: payload.host,
    });
    await notifyMany(
      newlyAdded.map((recipient) => ({
        recipient,
        type: "groupCallStarted",
        content: `${req.user.username} added you to a live ${meeting.callType} call.`,
        relatedEntity: meeting._id,
        relatedUser: req.user._id,
      })),
    );
  }

  res.status(201).json(payload);
};

