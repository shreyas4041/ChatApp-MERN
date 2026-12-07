import { useEffect, useRef, useState } from "react";
import api from "../api";
import { compareSamples, isWeak, readStats } from "../utils/networkQuality";

const EVERY_SECONDS = 4;
const average = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : undefined);

/**
 * Watches the connection while `active`. Returns "" when fine, "weak" or
 * "lost" otherwise, and sends one summary to the server when it ends.
 * `getPeers` returns the current RTCPeerConnections.
 */
const useNetworkQuality = (active, getPeers, { kind, refId }) => {
  const [state, setState] = useState("");
  const getPeersRef = useRef(getPeers);
  getPeersRef.current = getPeers;

  useEffect(() => {
    if (!active) return undefined;
    const started = Date.now();
    const previous = new Map(); // pc -> snapshot
    const totals = { rtt: [], loss: [], jitter: [], out: [], in: [], type: null, failed: false, peers: 0 };
    let badInARow = 0;

    const tick = async () => {
      const peers = (getPeersRef.current() || []).filter((pc) => pc && pc.connectionState !== "closed");
      totals.peers = Math.max(totals.peers, peers.length);
      let weak = false;
      let lost = false;
      for (const pc of peers) {
        if (pc.connectionState === "disconnected" || pc.connectionState === "failed") {
          lost = true;
          totals.failed = totals.failed || pc.connectionState === "failed";
          continue;
        }
        if (pc.connectionState !== "connected") continue;
        let current;
        try {
          current = readStats(await pc.getStats());
        } catch {
          continue;
        }
        const before = previous.get(pc);
        previous.set(pc, current);
        if (!before) continue;
        const delta = compareSamples(before, current, EVERY_SECONDS);
        weak = weak || isWeak(delta);
        if (delta.rttMs != null) totals.rtt.push(delta.rttMs);
        if (delta.jitterMs != null) totals.jitter.push(delta.jitterMs);
        totals.loss.push(delta.packetLossPct);
        totals.out.push(delta.outgoingKbps);
        totals.in.push(delta.incomingKbps);
        totals.type = delta.candidateType || totals.type;
      }
      // One bad reading is noise; two in a row is worth saying.
      badInARow = weak ? badInARow + 1 : 0;
      setState(lost ? "lost" : badInARow >= 2 ? "weak" : "");
    };

    const timer = setInterval(tick, EVERY_SECONDS * 1000);
    return () => {
      clearInterval(timer);
      setState("");
      if (!totals.loss.length && !totals.failed) return;
      api
        .post("/calls/quality", {
          kind,
          refId,
          durationSec: Math.round((Date.now() - started) / 1000),
          avgRttMs: average(totals.rtt),
          maxRttMs: totals.rtt.length ? Math.max(...totals.rtt) : undefined,
          packetLossPct: average(totals.loss),
          jitterMs: average(totals.jitter),
          outgoingKbps: average(totals.out),
          incomingKbps: average(totals.in),
          candidateType: totals.type || undefined,
          connectionFailed: totals.failed,
          participants: totals.peers + 1,
        })
        .catch(() => {});
    };
  }, [active, kind, refId]);

  return state;
};

export default useNetworkQuality;
