import React, { useCallback, useEffect, useState } from "react";
import { Mic, Video, Volume2 } from "lucide-react";
import { Modal } from "../ui";

const canSwitchSpeaker =
  typeof HTMLMediaElement !== "undefined" &&
  typeof HTMLMediaElement.prototype.setSinkId === "function";

const SelectGroup = ({ icon: Icon, label, devices, value, onChange }) => {
  if (!devices.length) return null;
  return (
    <label className="block space-y-1.5">
      <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted">
        <Icon size={14} className="text-accent" />
        {label}
      </span>
      <select
        value={value || devices[0]?.deviceId || ""}
        onChange={(e) => onChange(e.target.value)}
        className="h-11 w-full rounded-xl border border-line bg-elevated px-3 text-sm text-ink outline-none focus:border-accent"
      >
        {devices.map((d, idx) => (
          <option key={d.deviceId || idx} value={d.deviceId}>
            {d.label || `${label} ${idx + 1}`}
          </option>
        ))}
      </select>
    </label>
  );
};

/**
 * Lets the user switch microphone, camera, and speaker output mid-call.
 */
const DevicePickerModal = ({
  open,
  onClose,
  selectedDevices,
  onSelectMic,
  onSelectCamera,
  onSelectSpeaker,
}) => {
  const [devices, setDevices] = useState({ audioinput: [], videoinput: [], audiooutput: [] });
  const [switching, setSwitching] = useState(false);

  const refresh = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      setDevices({
        audioinput: all.filter((d) => d.kind === "audioinput"),
        videoinput: all.filter((d) => d.kind === "videoinput"),
        audiooutput: canSwitchSpeaker ? all.filter((d) => d.kind === "audiooutput") : [],
      });
    } catch {
      /* ignore enumeration errors */
    }
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    refresh();
    navigator.mediaDevices?.addEventListener?.("devicechange", refresh);
    return () => navigator.mediaDevices?.removeEventListener?.("devicechange", refresh);
  }, [open, refresh]);

  const runSwitch = (fn) => async (id) => {
    if (!fn || switching) return;
    setSwitching(true);
    try {
      await fn(id);
    } finally {
      setSwitching(false);
    }
  };

  const hasAny =
    devices.audioinput.length + devices.videoinput.length + devices.audiooutput.length > 0;

  return (
    <Modal open={open} onClose={onClose} title="Audio & video devices" size="sm">
      <div className="space-y-4">
        {!hasAny ? (
          <p className="py-4 text-center text-sm text-muted">
            No selectable media devices detected in this browser.
          </p>
        ) : (
          <>
            <SelectGroup
              icon={Mic}
              label="Microphone"
              devices={devices.audioinput}
              value={selectedDevices?.audioInput}
              onChange={runSwitch(onSelectMic)}
            />
            <SelectGroup
              icon={Video}
              label="Camera"
              devices={devices.videoinput}
              value={selectedDevices?.videoInput}
              onChange={runSwitch(onSelectCamera)}
            />
            <SelectGroup
              icon={Volume2}
              label="Speaker"
              devices={devices.audiooutput}
              value={selectedDevices?.audioOutput}
              onChange={onSelectSpeaker}
            />
          </>
        )}
      </div>
    </Modal>
  );
};

export default DevicePickerModal;
