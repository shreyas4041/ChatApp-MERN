import React, { useState } from "react";
import { useDispatch } from "react-redux";
import { Clock } from "lucide-react";
import { createReminder } from "../../redux/actions/threadActions";
import { snippetOf } from "../../utils/chat";
import { Button, Input, Modal } from "../ui";

const tomorrowMorning = () => {
  const when = new Date();
  when.setDate(when.getDate() + 1);
  when.setHours(9, 0, 0, 0);
  return when;
};

const PRESETS = [
  { label: "In 20 minutes", when: () => new Date(Date.now() + 20 * 60000) },
  { label: "In 1 hour", when: () => new Date(Date.now() + 3600000) },
  { label: "In 3 hours", when: () => new Date(Date.now() + 3 * 3600000) },
  { label: "Tomorrow at 9:00", when: tomorrowMorning },
];

// "Remind me about this message"
const ReminderModal = ({ message, onClose }) => {
  const dispatch = useDispatch();
  const [custom, setCustom] = useState("");

  const remind = async (when) => {
    const saved = await dispatch(createReminder({ messageId: message._id, remindAt: when }));
    if (saved) onClose();
  };

  return (
    <Modal open={Boolean(message)} onClose={onClose} title="Remind me about this" size="sm" mobileFull={false}>
      <p className="mb-4 truncate rounded-xl bg-elevated px-3 py-2 text-sm text-muted">{snippetOf(message)}</p>
      <div className="flex flex-col gap-2">
        {PRESETS.map((preset) => (
          <Button key={preset.label} variant="soft" startIcon={<Clock size={15} />} onClick={() => remind(preset.when())}>
            {preset.label}
          </Button>
        ))}
      </div>
      <form
        className="mt-4 flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (custom) remind(new Date(custom));
        }}
      >
        <Input
          type="datetime-local"
          label="Or pick a time"
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          wrapperClassName="flex-1"
        />
        <Button type="submit" disabled={!custom}>
          Set
        </Button>
      </form>
    </Modal>
  );
};

export default ReminderModal;
