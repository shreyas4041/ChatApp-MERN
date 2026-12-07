const crypto = require("crypto");
const User = require("../models/User");
const { emitToUsers } = require("../socketSetup");
const { notify } = require("../services/notificationService");
const { createLog, markAnswered, finishLog } = require("../services/callLogService");
const { logError } = require("../services/eventLogService");
const presence = require("./presence");
const meetingRooms = require("./meetingRooms");
const { idOf } = require("../utils/conversationService");
const { isValidObjectId } = require("../utils/validation");

const RING_TIMEOUT_MS = Number(process.env.CALL_RING_TIMEOUT_MS) || 45000;
const RECONNECT_GRACE_MS = Number(process.env.CALL_RECONNECT_GRACE_MS) || 12000;
const MAX_BUFFERED_CANDIDATES = 100;

const calls = new Map(); // userId -> active call
const waitingCalls = new Map(); // calleeId -> waiting incoming call
const heldCalls = new Map(); // holderUserId -> parked call

const peerOf = (call, userId) => (call.callerId === userId ? call.calleeId : call.callerId);
const isRinging = (call) => Boolean(call) && !call.answeredAt && !call.ended;

const publicProfile = (user) => ({
  _id: idOf(user),
  username: user.username,
  avatar: user.avatar,
  firstName: user.firstName,
  lastName: user.lastName,
});

const release = (call) => {
  if (!call) return;
  call.ended = true;
  clearTimeout(call.timer);
  Object.values(call.graceTimers || {}).forEach(clearTimeout);
  if (calls.get(call.callerId) === call) calls.delete(call.callerId);
  if (calls.get(call.calleeId) === call) calls.delete(call.calleeId);
  if (waitingCalls.get(call.calleeId) === call) waitingCalls.delete(call.calleeId);
  if (heldCalls.get(call.callerId) === call) heldCalls.delete(call.callerId);
  if (heldCalls.get(call.calleeId) === call) heldCalls.delete(call.calleeId);
};

const endCall = (call, status) => {
  if (!call || call.ended) return;
  release(call);
  call.finalStatus = status;
  if (call.logId) {
    finishLog(call.logId, status, call.answeredAt).catch((err) =>
      logError("socket", "call_log_finish_failed", err),
    );
  }
};

// Called when a 1:1 call is escalated into a multi-party meeting.
const endUserCallForEscalation = (userId) => {
  const uid = String(userId);
  const call = calls.get(uid) || heldCalls.get(uid);
  if (call && !call.ended) {
    endCall(call, "completed");
  }
};

const registerCallHandlers = (io, socket) => {
  const userId = socket.userId;
  const me = () => publicProfile(socket.user);

  const toPeer = (call, event, payload) => {
    const peerId = peerOf(call, userId);
    const socketId = call.sockets[peerId];
    if (socketId) io.to(socketId).emit(event, payload);
    else emitToUsers([peerId], event, payload);
  };

  const ownsCall = (call) => !call.sockets[userId] || call.sockets[userId] === socket.id;

  const dismissOtherDevices = (call, action) => {
    socket.to(userId).emit("callHandledElsewhere", { from: { _id: call.callerId }, action });
  };

  const notifyMissed = (calleeId, callType) =>
    notify({
      recipient: calleeId,
      type: "callMissed",
      content: `Missed ${callType} call from ${socket.user.username}.`,
      relatedUser: userId,
    });

  socket.on("callUser", async (data = {}) => {
    const calleeId = data.userToCallId;
    const callType = data.callType === "video" ? "video" : "audio";
    const fail = (message) => socket.emit("callError", { message });

    if (!isValidObjectId(calleeId) || !data.signalData) return fail("Call request missing data.");
    if (calleeId === userId) return fail("Cannot call yourself.");
    if (calls.has(userId) || meetingRooms.isUserInMeeting(userId)) {
      return fail("You are already in a call or meeting.");
    }

    const calleeInMeeting = meetingRooms.isUserInMeeting(calleeId);
    const calleeExistingCall = calls.get(calleeId);
    const calleeCanTakeWaiting =
      !calleeInMeeting &&
      calleeExistingCall &&
      Boolean(calleeExistingCall.answeredAt) &&
      !waitingCalls.has(calleeId) &&
      !heldCalls.has(calleeId);
    const calleeHardBusy = calleeInMeeting || (Boolean(calleeExistingCall) && !calleeCanTakeWaiting);

    const call = {
      callId: crypto.randomUUID(),
      callerId: userId,
      calleeId,
      callType,
      isWaiting: Boolean(calleeCanTakeWaiting),
      logId: null,
      answeredAt: null,
      ready: false,
      ended: false,
      timer: null,
      sockets: { [userId]: socket.id },
      graceTimers: {},
      pendingCandidates: [],
    };

    calls.set(userId, call);
    if (calleeCanTakeWaiting) {
      waitingCalls.set(calleeId, call);
    } else if (!calleeHardBusy) {
      calls.set(calleeId, call);
    }

    try {
      const users = await User.find({ _id: { $in: [userId, calleeId] } }).select(
        "blockedUsers accountStatus",
      );
      const callee = users.find((u) => idOf(u) === calleeId);
      const caller = users.find((u) => idOf(u) === userId);
      if (!callee || !caller || callee.accountStatus === "banned") {
        release(call);
        return fail("This user can't be reached.");
      }
      const blocked =
        callee.blockedUsers.some((b) => idOf(b) === userId) ||
        caller.blockedUsers.some((b) => idOf(b) === calleeId);
      if (blocked) {
        release(call);
        return fail("You cannot call this user.");
      }
      if (call.ended) return;

      if (!presence.isOnline(calleeId)) {
        release(call);
        socket.emit("userOffline", { from: { _id: calleeId } });
        await createLog({ callerId: userId, calleeId, callType, status: "missed" });
        await notifyMissed(calleeId, callType);
        return;
      }

      if (calleeHardBusy) {
        release(call);
        socket.emit("userBusy", {
          from: { _id: calleeId },
          reason: calleeInMeeting ? "in_meeting" : "on_call",
        });
        if (calleeInMeeting) {
          emitToUsers([calleeId], "missedCallWhileInMeeting", { from: me(), callType });
        }
        await createLog({ callerId: userId, calleeId, callType, status: "busy" });
        await notifyMissed(calleeId, callType);
        return;
      }

      const log = await createLog({ callerId: userId, calleeId, callType });
      call.logId = log._id;
      if (call.ended) {
        await finishLog(log._id, call.finalStatus || "cancelled");
        return;
      }

      call.timer = setTimeout(async () => {
        if (!isRinging(call)) return;
        const wasWaiting = call.isWaiting;
        endCall(call, wasWaiting ? "busy" : "missed");
        if (wasWaiting) {
          emitToUsers([userId], "userBusy", { from: { _id: calleeId }, reason: "on_call" });
          emitToUsers([calleeId], "callWaitingEnded", { callId: call.callId, from: me() });
        } else {
          emitToUsers([userId, calleeId], "callTimeout", { callerId: userId, calleeId });
        }
        try {
          await notifyMissed(calleeId, callType);
        } catch (err) {
          logError("socket", "missed_call_notify_failed", err);
        }
      }, RING_TIMEOUT_MS);

      if (calleeCanTakeWaiting) {
        const targetSock = calleeExistingCall.sockets[calleeId];
        const waitingPayload = {
          callId: call.callId,
          signal: data.signalData,
          from: me(),
          callType,
        };
        if (targetSock) io.to(targetSock).emit("callWaiting", waitingPayload);
        else emitToUsers([calleeId], "callWaiting", waitingPayload);
        socket.emit("callRingingWaiting", { to: { _id: calleeId } });
      } else {
        emitToUsers([calleeId], "incomingCall", {
          signal: data.signalData,
          from: me(),
          callType,
        });
      }

      call.ready = true;
      if (!calleeCanTakeWaiting) {
        call.pendingCandidates.splice(0).forEach((candidate) =>
          emitToUsers([calleeId], "iceCandidate", { candidate, from: { _id: userId } }),
        );
      }
    } catch (err) {
      release(call);
      logError("socket", "call_start_failed", err, { user: userId });
      fail("Could not start the call.");
    }
  });

  socket.on("answerCall", (data = {}) => {
    const call = calls.get(userId);
    if (!data.signalData) return socket.emit("callError", { message: "Answer data missing." });
    if (!isRinging(call) || call.calleeId !== userId || call.callerId !== data.to) {
      return socket.emit("callEnded", { from: { _id: data.to } });
    }

    clearTimeout(call.timer);
    call.answeredAt = new Date();
    call.sockets[userId] = socket.id;
    dismissOtherDevices(call, "answered");
    if (call.logId) markAnswered(call.logId).catch(() => {});

    toPeer(call, "callAccepted", { signal: data.signalData, from: me() });
  });

  // Callee accepts a waiting second call -> puts their first call on hold.
  socket.on("callWaitingAccept", (data = {}) => {
    const waiting = waitingCalls.get(userId);
    if (!waiting || waiting.callId !== data.callId || !data.signalData) {
      return socket.emit("callWaitingEnded", { callId: data.callId });
    }

    const prevCall = calls.get(userId);
    if (prevCall && !prevCall.ended) {
      heldCalls.set(userId, prevCall);
      prevCall.heldBy = userId;
      toPeer(prevCall, "callHoldState", { from: me(), onHold: true });
    }

    waitingCalls.delete(userId);
    waiting.isWaiting = false;
    clearTimeout(waiting.timer);
    waiting.answeredAt = new Date();
    waiting.sockets[userId] = socket.id;
    calls.set(userId, waiting);
    if (waiting.logId) markAnswered(waiting.logId).catch(() => {});

    toPeer(waiting, "callAccepted", { signal: data.signalData, from: me() });
    waiting.pendingCandidates.splice(0).forEach((candidate) =>
      socket.emit("iceCandidate", { candidate, from: { _id: waiting.callerId } }),
    );
  });

  socket.on("callWaitingDecline", (data = {}) => {
    const waiting = waitingCalls.get(userId);
    if (!waiting || (data.callId && waiting.callId !== data.callId)) return;
    endCall(waiting, "busy");
    emitToUsers([waiting.callerId], "userBusy", { from: me(), reason: "on_call" });
  });

  // Hold / Resume toggle on active 1:1 call.
  socket.on("callHoldState", (data = {}) => {
    const call = calls.get(userId);
    if (!call || !ownsCall(call)) return;
    const onHold = Boolean(data.onHold);
    call.heldBy = onHold ? userId : null;
    toPeer(call, "callHoldState", { from: me(), onHold });
  });

  // Swap active call <-> held call (when juggling 2 calls).
  socket.on("callSwap", () => {
    const active = calls.get(userId);
    const held = heldCalls.get(userId);
    if (!active || !held || held.ended) return;

    heldCalls.set(userId, active);
    active.heldBy = userId;
    toPeer(active, "callHoldState", { from: me(), onHold: true });

    calls.set(userId, held);
    held.heldBy = null;
    toPeer(held, "callHoldState", { from: me(), onHold: false });

    socket.emit("callSwapped", { activePeerId: peerOf(held, userId) });
  });

  socket.on("signal", (data = {}) => {
    const call = calls.get(userId) || heldCalls.get(userId);
    if (!call || !data.signalData) return;
    const targetCall = peerOf(call, userId) === data.to ? call : null;
    if (!targetCall || !ownsCall(targetCall)) return;
    toPeer(targetCall, "signal", { signalData: data.signalData, from: { _id: userId } });
  });

  socket.on("iceCandidate", (data = {}) => {
    const candidateCall =
      [calls.get(userId), heldCalls.get(userId), waitingCalls.get(userId)].find(
        (c) => c && peerOf(c, userId) === data.to,
      ) || null;
    if (!data.candidate || !candidateCall || !ownsCall(candidateCall)) return;
    if (!candidateCall.ready || candidateCall.isWaiting) {
      if (candidateCall.pendingCandidates.length < MAX_BUFFERED_CANDIDATES) {
        candidateCall.pendingCandidates.push(data.candidate);
      }
      return;
    }
    toPeer(candidateCall, "iceCandidate", { candidate: data.candidate, from: { _id: userId } });
  });

  socket.on("callMediaState", (data = {}) => {
    const call = calls.get(userId);
    if (!call || !ownsCall(call)) return;
    toPeer(call, "callMediaState", {
      from: { _id: userId },
      muted: Boolean(data.muted),
      cameraOff: Boolean(data.cameraOff),
      sharingScreen: Boolean(data.sharingScreen),
    });
  });

  const decline = () => {
    const call = calls.get(userId);
    if (!isRinging(call) || call.calleeId !== userId) return false;
    endCall(call, "rejected");
    dismissOtherDevices(call, "declined");
    toPeer(call, "callRejected", { from: me() });
    return true;
  };

  socket.on("callRejected", () => decline());

  socket.on("endCall", (data = {}) => {
    const call = calls.get(userId);
    const held = heldCalls.get(userId);
    const targetCall =
      data.to && held && peerOf(held, userId) === data.to
        ? held
        : call;
    if (!targetCall) return;

    const peerId = peerOf(targetCall, userId);
    if (data.to && data.to !== peerId) return;

    if (targetCall.isWaiting && targetCall.callerId === userId) {
      const calleeId = targetCall.calleeId;
      endCall(targetCall, "cancelled");
      emitToUsers([calleeId], "callWaitingEnded", { callId: targetCall.callId, from: me() });
      return;
    }

    if (isRinging(targetCall) && targetCall.calleeId === userId) {
      decline();
      return;
    }
    if (!ownsCall(targetCall)) return;

    const wasHeld = targetCall === held;
    endCall(targetCall, targetCall.answeredAt ? "completed" : "cancelled");
    if (targetCall.ready) toPeer(targetCall, "callEnded", { from: me() });

    const promoteHeldFor = (holderId, holderProfile) => {
      const parked = heldCalls.get(holderId);
      if (!parked || parked.ended) return;
      heldCalls.delete(holderId);
      calls.set(holderId, parked);
      parked.heldBy = null;
      const otherId = peerOf(parked, holderId);
      emitToUsers([otherId], "callHoldState", { from: holderProfile, onHold: false });
      emitToUsers([holderId], "heldCallPromoted", { peerId: otherId });
    };

    // If active call ended while a call is on hold (for either participant), restore the held call.
    if (!wasHeld && held && !held.ended) {
      promoteHeldFor(userId, me());
    }
    if (peerId !== userId && !calls.has(peerId) && heldCalls.has(peerId)) {
      promoteHeldFor(peerId, { _id: peerId });
    }
  });

  socket.on("callResume", (data = {}) => {
    const call = calls.get(userId);
    if (!call || peerOf(call, userId) !== data.peerId || !call.graceTimers[userId]) {
      if (!call) socket.emit("callEnded", { from: { _id: data.peerId } });
      return;
    }
    clearTimeout(call.graceTimers[userId]);
    delete call.graceTimers[userId];
    call.sockets[userId] = socket.id;
    socket.emit("callResumed", { peerId: data.peerId });
  });

  return {
    onDisconnect: (lastSocket) => {
      const waiting = waitingCalls.get(userId);
      if (waiting) {
        endCall(waiting, "busy");
        emitToUsers([waiting.callerId], "userBusy", { from: me(), reason: "on_call" });
      }

      const call = calls.get(userId);
      if (!call) return;
      const peerId = peerOf(call, userId);
      const wasOnCall = call.sockets[userId] === socket.id;

      if (call.isWaiting && call.callerId === userId && wasOnCall) {
        endCall(call, "cancelled");
        emitToUsers([peerId], "callWaitingEnded", { callId: call.callId, from: me() });
        return;
      }

      if (isRinging(call)) {
        if (call.callerId === userId && wasOnCall) {
          endCall(call, "cancelled");
          if (call.ready) emitToUsers([peerId], "callEnded", { from: { _id: userId } });
        } else if (call.calleeId === userId && lastSocket) {
          endCall(call, "missed");
          toPeer(call, "callEnded", { from: { _id: userId } });
        }
        return;
      }

      if (!wasOnCall) return;
      call.graceTimers[userId] = setTimeout(() => {
        if (call.ended) return;
        endCall(call, "completed");
        const peerSocket = call.sockets[peerId];
        const payload = { from: { _id: userId } };
        if (peerSocket) io.to(peerSocket).emit("callEnded", payload);
        else emitToUsers([peerId], "callEnded", payload);
      }, RECONNECT_GRACE_MS);
    },
  };
};

const activeCallCount = () => new Set(calls.values()).size;

module.exports = { registerCallHandlers, activeCallCount, endUserCallForEscalation };
