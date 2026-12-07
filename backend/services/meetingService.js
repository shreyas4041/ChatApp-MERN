const Meeting = require("../models/Meeting");
const Conversation = require("../models/Conversation");
const { notify, cancelScheduledNotifications } = require("./notificationService");
const { emitToUsers } = require("../socketSetup");
const rooms = require("../socket/meetingRooms");

const REMINDER_LEAD_MS = 10 * 60 * 1000; // remind 10 minutes before
const RECURRENCE_MS = { daily: 24 * 3600 * 1000, weekly: 7 * 24 * 3600 * 1000 };

const idOf = (value) => String(value?._id || value);

// The date is part of the id so each occurrence of a repeating meeting gets its own job.
const reminderJobId = (meeting, userId) =>
  `meeting-reminder-${meeting._id}-${userId}-${meeting.scheduledFor?.getTime() || 0}`;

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
            recipient === idOf(meeting.host) || !hostUsername ? "" : ` (hosted by ${hostUsername})`
          }.`,
          relatedEntity: meeting._id,
          relatedUser: idOf(meeting.host),
        },
        { delay, jobId: reminderJobId(meeting, recipient) },
      ),
    ),
  );
};

const cancelReminders = (meeting) =>
  cancelScheduledNotifications(
    [meeting.host, ...meeting.invitees].map((u) => reminderJobId(meeting, idOf(u))),
  );

// Moves a repeating meeting to its next date. Returns false for one-off meetings.
const rollRecurringMeeting = async (meeting) => {
  const step = RECURRENCE_MS[meeting.recurrence];
  if (!step || !meeting.scheduledFor) return false;

  await cancelReminders(meeting);
  let next = meeting.scheduledFor.getTime();
  do {
    next += step;
  } while (next <= Date.now());

  meeting.scheduledFor = new Date(next);
  meeting.status = "scheduled";
  meeting.startedAt = undefined;
  await meeting.save();
  await scheduleReminders(meeting);
  return true;
};

const recordJoin = (meetingId, user) =>
  Meeting.updateOne(
    { _id: meetingId },
    {
      $push: {
        attendance: {
          $each: [
            {
              user: user._id,
              username: user.username,
              firstName: user.firstName,
              lastName: user.lastName,
              joinedAt: new Date(),
            },
          ],
          $slice: -500,
        },
      },
    },
  );

// Closes open attendance entries: one person's, or everyone's when userId is omitted.
const closeAttendance = async (code, userId) => {
  const meeting = await Meeting.findOne({ code }).select("attendance").lean();
  if (!meeting) return;
  const now = new Date();
  const open = (meeting.attendance || []).filter(
    (a) => !a.leftAt && (!userId || idOf(a.user) === idOf(userId)),
  );
  for (const entry of open) {
    await Meeting.updateOne(
      { _id: meeting._id },
      {
        $set: {
          "attendance.$[e].leftAt": now,
          "attendance.$[e].durationSeconds": Math.round((now - entry.joinedAt) / 1000),
        },
      },
      { arrayFilters: [{ "e.user": entry.user, "e.joinedAt": entry.joinedAt, "e.leftAt": null }] },
    );
  }
};

// Tells a channel how many people are in its huddle right now.
const announceHuddle = async (meeting) => {
  if (!meeting?.isHuddle || !meeting.conversation) return;
  const conversation = await Conversation.findById(meeting.conversation).select("members");
  if (!conversation) return;
  emitToUsers(conversation.members, "huddleUpdated", {
    conversationId: String(conversation._id),
    code: meeting.code,
    participantCount: rooms.roomSize(meeting.code),
  });
};

module.exports = {
  scheduleReminders,
  cancelReminders,
  rollRecurringMeeting,
  recordJoin,
  closeAttendance,
  announceHuddle,
};
