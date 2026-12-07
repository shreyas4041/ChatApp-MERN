import React, { useEffect, useState } from "react";
import { useDispatch } from "react-redux";
import { updateGroupDetails } from "../../redux/actions/chatActions";
import { updateChannel } from "../../redux/actions/workspaceActions";
import { Button, Input, Textarea } from "../ui";

const fieldsOf = (c) => ({ topic: c.topic || "", description: c.description || "", rules: c.rules || "" });

// Topic (channels), description and rules. Everyone reads; admins edit.
const GroupDetails = ({ conversation, canEdit }) => {
  const dispatch = useDispatch();
  const [form, setForm] = useState(() => fieldsOf(conversation));
  const [saving, setSaving] = useState(false);
  const { isChannel, topic, description, rules } = conversation;

  useEffect(() => {
    setForm(fieldsOf(conversation));
  }, [conversation._id, topic, description, rules]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!canEdit) {
    const shown = [
      ["Topic", topic],
      ["Description", description],
      ["Rules", rules],
    ].filter(([, value]) => value);
    return shown.map(([label, value]) => (
      <div key={label} className="mb-4">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-muted">{label}</h4>
        <p className="mt-1 whitespace-pre-wrap break-words text-sm text-ink">{value}</p>
      </div>
    ));
  }

  const saved = fieldsOf(conversation);
  const dirty = Object.keys(saved).some((key) => saved[key] !== form[key]);
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const save = async () => {
    setSaving(true);
    if (isChannel && form.topic !== saved.topic) {
      await dispatch(updateChannel(conversation._id, { topic: form.topic }));
    }
    if (form.description !== saved.description || form.rules !== saved.rules) {
      await dispatch(
        updateGroupDetails(conversation._id, { description: form.description, rules: form.rules }),
      );
    }
    setSaving(false);
  };

  return (
    <div className="mb-5 space-y-3">
      {isChannel && <Input label="Topic" name="topic" maxLength={250} value={form.topic} onChange={set("topic")} />}
      <Textarea label="Description" name="description" rows={2} maxLength={500} value={form.description} onChange={set("description")} />
      <Textarea label="Rules" name="rules" rows={3} maxLength={1000} value={form.rules} onChange={set("rules")} />
      {dirty && (
        <Button size="sm" loading={saving} onClick={save}>
          Save details
        </Button>
      )}
    </div>
  );
};

export default GroupDetails;
