// ICE candidates and renegotiation messages can arrive before the peer
// connection exists (for example while the phone is still ringing). They are
// buffered here until the call engine subscribes, and cleared between calls.
let buffer = [];
let listener = null;

export const pushCallSignal = (message) => {
  if (listener) listener(message);
  else if (buffer.length < 200) buffer.push(message);
};

export const subscribeCallSignals = (handler) => {
  listener = handler;
  const pending = buffer;
  buffer = [];
  pending.forEach(handler);
  return () => {
    if (listener === handler) listener = null;
  };
};

export const resetCallSignals = () => {
  buffer = [];
  listener = null;
};

// Which of caller/callee is the OTHER person.
export const peerOfCall = (call, myId) =>
  call.caller?._id === myId ? call.callee : call.caller;

export const isCallActive = (call) =>
  call.isMakingCall || call.isReceivingCall || call.isCallInProgress;
