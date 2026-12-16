const Conversation = require("../models/Conversation");
const { isMember, loadConversationForUser, emitConversationToMembers } = require("../utils/conversationService");
const { MAX_TASK_TEXT, parseTaskDetails, notifyAssignee, compareTasks } = require("../services/taskService");
const { isValidObjectId } = require("../utils/validation");

const getMemberConversation = async (req, res, conversationId) => {
  if (!isValidObjectId(conversationId)) {
    res.status(400).json({ message: "Invalid conversation ID" });
    return null;
  }
  const conversation = await Conversation.findById(conversationId);
  if (!conversation) {
    res.status(404).json({ message: "Conversation not found" });
    return null;
  }
  if (!isMember(conversation, req.user._id)) {
    res.status(403).json({ message: "Not a member of this conversation" });
    return null;
  }
  return conversation;
};

// PUT /api/conversations/:conversationId/notes  { notes }
exports.updateNotes = async (req, res) => {
  const conversation = await getMemberConversation(req, res, req.params.conversationId);
  if (!conversation) return;
  const notes = typeof req.body?.notes === "string" ? req.body.notes.slice(0, 8000) : "";
  conversation.notes = notes;
  await conversation.save({ timestamps: false });
  await emitConversationToMembers(conversation._id, "groupDetailsUpdated");
  res.json(await loadConversationForUser(conversation._id, req.user._id));
};

// GET /api/conversations/tasks/mine : tasks assigned to you, and your own
// unassigned ones, across every chat.
exports.listMyTasks = async (req, res) => {
  const me = String(req.user._id);
  const conversations = await Conversation.find({
    members: req.user._id,
    $or: [{ "tasks.assignee": req.user._id }, { "tasks.createdBy": req.user._id }],
  })
    .select("name isChannel isGroupChat isSaved tasks")
    .lean();

  const tasks = conversations.flatMap(({ tasks: list, ...conversation }) =>
    list
      .filter((task) => String(task.assignee || task.createdBy) === me)
      .map((task) => ({ ...task, conversation })),
  );
  res.json(tasks.sort(compareTasks));
};

// POST /api/conversations/:conversationId/tasks  { text, assigneeId?, dueAt? }
exports.addTask = async (req, res) => {
  const conversation = await getMemberConversation(req, res, req.params.conversationId);
  if (!conversation) return;
  const text = typeof req.body?.text === "string" ? req.body.text.trim().slice(0, MAX_TASK_TEXT) : "";
  if (!text) return res.status(400).json({ message: "Task text is required." });
  const { patch, error } = parseTaskDetails(conversation, req.body);
  if (error) return res.status(400).json({ message: error });

  conversation.tasks.push({
    text,
    done: false,
    createdBy: req.user._id,
    updatedAt: new Date(),
    ...patch,
  });
  await conversation.save({ timestamps: false });
  await notifyAssignee(conversation, conversation.tasks[conversation.tasks.length - 1], req.user);
  await emitConversationToMembers(conversation._id, "groupDetailsUpdated");
  res.status(201).json(await loadConversationForUser(conversation._id, req.user._id));
};

// PUT /api/conversations/:conversationId/tasks/:taskId  { done, text, assigneeId, dueAt }
exports.updateTask = async (req, res) => {
  const conversation = await getMemberConversation(req, res, req.params.conversationId);
  if (!conversation) return;
  const task = conversation.tasks.id(req.params.taskId);
  if (!task) return res.status(404).json({ message: "Task not found." });

  const { patch, error } = parseTaskDetails(conversation, req.body);
  if (error) return res.status(400).json({ message: error });
  const previousAssignee = String(task.assignee || "");
  const previousDue = task.dueAt?.getTime() || 0;

  if (typeof req.body?.done === "boolean") task.done = req.body.done;
  if (typeof req.body?.text === "string" && req.body.text.trim()) {
    task.text = req.body.text.trim().slice(0, MAX_TASK_TEXT);
  }
  Object.assign(task, patch);
  // A new due date deserves a new reminder.
  if ((task.dueAt?.getTime() || 0) !== previousDue) task.reminderSentAt = null;
  task.updatedAt = new Date();
  await conversation.save({ timestamps: false });
  if (String(task.assignee || "") !== previousAssignee) {
    await notifyAssignee(conversation, task, req.user);
  }
  await emitConversationToMembers(conversation._id, "groupDetailsUpdated");
  res.json(await loadConversationForUser(conversation._id, req.user._id));
};

// DELETE /api/conversations/:conversationId/tasks/:taskId
exports.deleteTask = async (req, res) => {
  const conversation = await getMemberConversation(req, res, req.params.conversationId);
  if (!conversation) return;
  const task = conversation.tasks.id(req.params.taskId);
  if (!task) return res.status(404).json({ message: "Task not found." });

  task.deleteOne();
  await conversation.save({ timestamps: false });
  await emitConversationToMembers(conversation._id, "groupDetailsUpdated");
  res.json(await loadConversationForUser(conversation._id, req.user._id));
};
