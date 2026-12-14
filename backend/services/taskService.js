const Conversation = require("../models/Conversation");
const { notify } = require("./notificationService");
const { idOf, isMember } = require("../utils/conversationService");
const { isValidObjectId } = require("../utils/validation");

const MAX_TASK_TEXT = 240;

// Reads the optional assignee and due date of a task. A missing field is left
// alone; null or "" clears it.
const parseTaskDetails = (conversation, body = {}) => {
  const patch = {};
  if (body.assigneeId !== undefined) {
    if (!body.assigneeId) patch.assignee = null;
    else if (isValidObjectId(body.assigneeId) && isMember(conversation, body.assigneeId)) {
      patch.assignee = body.assigneeId;
    } else {
      return { error: "Tasks can only be assigned to members of this chat." };
    }
  }
  if (body.dueAt !== undefined) {
    if (!body.dueAt) patch.dueAt = null;
    else {
      const due = new Date(body.dueAt);
      if (Number.isNaN(due.getTime())) return { error: "That due date is not valid." };
      patch.dueAt = due;
    }
  }
  return { patch };
};

const placeName = (conversation) => {
  if (conversation.isSaved) return "Saved Messages";
  if (conversation.isChannel) return `#${conversation.name}`;
  return conversation.name || "a chat";
};

const notifyAssignee = async (conversation, task, actor) => {
  if (!task.assignee || idOf(task.assignee) === idOf(actor._id)) return;
  await notify({
    recipient: idOf(task.assignee),
    type: "taskAssigned",
    content: `${actor.username} assigned you a task in ${placeName(conversation)}: ${task.text.slice(0, 120)}`,
    relatedEntity: conversation._id,
    relatedUser: actor._id,
  });
};

// Reminds the assignee (or the creator) once, when an open task falls due.
const dispatchTaskReminders = async () => {
  const now = new Date();
  const isDue = { done: false, dueAt: { $ne: null, $lte: now }, reminderSentAt: null };
  const conversations = await Conversation.find({ tasks: { $elemMatch: isDue } })
    .select("name isChannel isSaved members tasks")
    .limit(50);

  for (const conversation of conversations) {
    for (const task of conversation.tasks) {
      if (task.done || !task.dueAt || task.dueAt > now || task.reminderSentAt) continue;
      // Atomic claim, so two ticks never remind twice.
      const claimed = await Conversation.updateOne(
        { _id: conversation._id, tasks: { $elemMatch: { _id: task._id, ...isDue } } },
        { $set: { "tasks.$.reminderSentAt": now } },
        { timestamps: false },
      );
      if (!claimed.modifiedCount) continue;
      const recipient = [task.assignee, task.createdBy].find((id) => id && isMember(conversation, id));
      if (!recipient) continue;
      await notify({
        recipient: idOf(recipient),
        type: "taskDue",
        content: `Task due in ${placeName(conversation)}: ${task.text.slice(0, 160)}`,
        relatedEntity: conversation._id,
      });
    }
  }
};

// Open tasks first, soonest due date first, undated last.
const compareTasks = (a, b) => {
  if (a.done !== b.done) return a.done ? 1 : -1;
  const at = a.dueAt ? new Date(a.dueAt).getTime() : Infinity;
  const bt = b.dueAt ? new Date(b.dueAt).getTime() : Infinity;
  return at === bt ? 0 : at - bt;
};

module.exports = { MAX_TASK_TEXT, parseTaskDetails, notifyAssignee, dispatchTaskReminders, compareTasks };
