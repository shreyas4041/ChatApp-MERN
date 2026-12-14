const Message = require("../models/Message");
const PollVote = require("../models/PollVote");
const Conversation = require("../models/Conversation");
const { emitToUsers } = require("../socketSetup");
const { populateMessageQuery } = require("./messageService");

const isPollClosed = (poll) =>
  Boolean(poll?.closed || (poll?.closesAt && new Date(poll.closesAt).getTime() <= Date.now()));

// Adds or removes one choice. Single-choice polls replace the previous choice.
const toggleChoice = (current, optionId, allowMultiple) => {
  if (current.includes(optionId)) return current.filter((id) => id !== optionId);
  return allowMultiple ? [...current, optionId] : [optionId];
};

const myAnonymousVotes = async (messageId, userId) => {
  const vote = await PollVote.findOne({ message: messageId, user: userId }).lean();
  return (vote?.options || []).map(String);
};

// Records the choice, then recounts every option from the stored votes.
const voteAnonymously = async (message, userId, optionId) => {
  const mine = await myAnonymousVotes(message._id, userId);
  const next = toggleChoice(mine, optionId, message.poll.allowMultiple);
  await PollVote.updateOne(
    { message: message._id, user: userId },
    { $set: { options: next } },
    { upsert: true },
  );

  const votes = await PollVote.find({ message: message._id }).select("options").lean();
  const counts = {};
  votes.forEach((v) => v.options.forEach((id) => (counts[id] = (counts[id] || 0) + 1)));
  message.poll.options.forEach((option) => {
    option.voteCount = counts[option._id] || 0;
  });
  return next;
};

// Closes polls whose end time has passed and tells everyone in the chat.
const closeExpiredPolls = async () => {
  const due = await Message.find({
    type: "poll",
    "poll.closed": false,
    "poll.closesAt": { $ne: null, $lte: new Date() },
  })
    .select("_id conversation")
    .limit(50);

  for (const item of due) {
    await Message.updateOne({ _id: item._id }, { $set: { "poll.closed": true } });
    const conversation = await Conversation.findById(item.conversation).select("members");
    if (!conversation) continue;
    const updated = await populateMessageQuery(Message.findById(item._id));
    emitToUsers(conversation.members, "messageUpdated", updated);
  }
};

module.exports = { isPollClosed, toggleChoice, myAnonymousVotes, voteAnonymously, closeExpiredPolls };
