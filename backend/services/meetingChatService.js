const Meeting = require("../models/Meeting");
const MeetingMessage = require("../models/MeetingMessage");
const Conversation = require("../models/Conversation");
const { emitToUsers, getIo } = require("../socketSetup");
const rooms = require("../socket/meetingRooms");
const { idOf } = require("../utils/conversationService");

const MAX_CHAT_LENGTH = 1000;
const HISTORY_LIMIT = 200;
const LIST_LIMIT = 50;
const AUTHOR_FIELDS = "username avatar firstName lastName";

const serialize = (message, code) => ({
  id: String(message._id),
  code,
  user: message.sender,
  text: message.text,
  timestamp: message.createdAt,
});

const isRemoved = (meeting, userId) =>
  (meeting.chatRemoved || []).some((u) => idOf(u) === String(userId));

const peopleOf = (meeting) => [
  meeting.host,
  ...(meeting.invitees || []),
  ...(meeting.attendance || []).map((a) => a.user),
];

// The chat of a group call or huddle belongs to whoever is in that group now.
// Any other meeting's chat belongs to the people who were part of the meeting.
// Someone the host removed or turned away can't read it.
const canReadChat = async (meeting, userId) => {
  if (isRemoved(meeting, userId)) return false;
  if (meeting.conversation) {
    return Boolean(await Conversation.exists({ _id: meeting.conversation, members: userId }));
  }
  return peopleOf(meeting).some((u) => idOf(u) === String(userId));
};

const readersOf = async (meeting) => {
  const people = meeting.conversation
    ? (await Conversation.findById(meeting.conversation).select("members").lean())?.members || []
    : peopleOf(meeting);
  return people.map(idOf).filter((id) => !isRemoved(meeting, id));
};

const loadChatHistory = async (meeting) => {
  const messages = await MeetingMessage.find({ meeting: meeting._id })
    .sort({ createdAt: -1 })
    .limit(HISTORY_LIMIT)
    .populate("sender", AUTHOR_FIELDS)
    .lean();
  return messages.reverse().map((m) => serialize(m, meeting.code));
};

const postChatMessage = async (meeting, senderId, text) => {
  const saved = await MeetingMessage.create({ meeting: meeting._id, sender: senderId, text });
  await Meeting.updateOne({ _id: meeting._id }, { $set: { lastChatAt: saved.createdAt } });
  await saved.populate("sender", AUTHOR_FIELDS);
  const message = serialize(saved.toObject(), meeting.code);

  // To the people in the room, and to everyone reading it from their chat list.
  getIo().to(rooms.roomName(meeting.code)).emit("meeting:chat", message);
  emitToUsers(await readersOf(meeting), "meetingChatMessage", message);
  return message;
};

// Meetings with something said in them that this person can read, newest first.
const listChats = async (userId) => {
  const myConversations = await Conversation.find({ members: userId }).distinct("_id");
  const meetings = await Meeting.find({
    lastChatAt: { $ne: null },
    chatRemoved: { $ne: userId },
    $or: [
      { conversation: { $in: myConversations } },
      {
        conversation: null,
        $or: [{ host: userId }, { invitees: userId }, { "attendance.user": userId }],
      },
    ],
  })
    .sort({ lastChatAt: -1 })
    .limit(LIST_LIMIT)
    .select("code title status isHuddle lastChatAt")
    .lean();

  const chats = await Promise.all(
    meetings.map(async (meeting) => {
      const last = await MeetingMessage.findOne({ meeting: meeting._id })
        .sort({ createdAt: -1 })
        .populate("sender", AUTHOR_FIELDS)
        .lean();
      if (!last) return null; // its only author has since deleted their account
      return {
        code: meeting.code,
        title: meeting.title,
        status: meeting.status,
        isHuddle: Boolean(meeting.isHuddle),
        lastMessage: serialize(last, meeting.code),
      };
    }),
  );
  return chats.filter(Boolean);
};

module.exports = { MAX_CHAT_LENGTH, canReadChat, loadChatHistory, postChatMessage, listChats };
