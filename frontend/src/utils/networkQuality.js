// Turns WebRTC statistics into simple numbers, and decides when to warn.

// One snapshot of a peer connection's getStats() report.
export const readStats = (report) => {
  const sample = { rttMs: null, jitterMs: null, lost: 0, received: 0, bytesSent: 0, bytesReceived: 0, candidateType: null };
  const byId = new Map();
  report.forEach((stat) => byId.set(stat.id, stat));
  report.forEach((stat) => {
    if (stat.type === "inbound-rtp") {
      sample.lost += stat.packetsLost || 0;
      sample.received += stat.packetsReceived || 0;
      sample.bytesReceived += stat.bytesReceived || 0;
      if (typeof stat.jitter === "number") sample.jitterMs = Math.max(sample.jitterMs || 0, stat.jitter * 1000);
    } else if (stat.type === "outbound-rtp") {
      sample.bytesSent += stat.bytesSent || 0;
    } else if (stat.type === "candidate-pair" && stat.state === "succeeded" && stat.nominated !== false) {
      if (typeof stat.currentRoundTripTime === "number") sample.rttMs = stat.currentRoundTripTime * 1000;
      sample.candidateType = byId.get(stat.localCandidateId)?.candidateType || sample.candidateType;
    }
  });
  return sample;
};

// What happened between two snapshots taken `seconds` apart.
export const compareSamples = (previous, current, seconds) => {
  const lost = Math.max(0, current.lost - previous.lost);
  const received = Math.max(0, current.received - previous.received);
  const total = lost + received;
  const kbps = (now, before) => Math.max(0, ((now - before) * 8) / 1000 / seconds);
  return {
    rttMs: current.rttMs,
    jitterMs: current.jitterMs,
    packetLossPct: total ? (lost / total) * 100 : 0,
    outgoingKbps: kbps(current.bytesSent, previous.bytesSent),
    incomingKbps: kbps(current.bytesReceived, previous.bytesReceived),
    candidateType: current.candidateType,
  };
};

export const isWeak = ({ rttMs, jitterMs, packetLossPct }) =>
  rttMs > 400 || jitterMs > 80 || packetLossPct > 6;
