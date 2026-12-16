import React, { useEffect, useRef, useState } from "react";
import { useDispatch } from "react-redux";
import { Plus, Trash2 } from "lucide-react";
import { updateChatPreferences } from "../../redux/actions/userActions";
import { Button, IconButton, Input, Modal } from "../ui";

const MAX_FOLDERS = 12;

const FoldersModal = ({ open, onClose, folders }) => {
  const dispatch = useDispatch();
  const [list, setList] = useState(folders);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (open && !wasOpenRef.current) setList(folders);
    wasOpenRef.current = open;
  }, [open, folders]);

  const save = async () => {
    const chatFolders = list.map((f) => ({ id: f.id, name: f.name.trim() })).filter((f) => f.name);
    await dispatch(updateChatPreferences({ chatFolders }));
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Chat folders"
      size="sm"
      mobileFull={false}
      footer={<Button onClick={save}>Save folders</Button>}
    >
      <div className="space-y-2">
        {list.map((folder, i) => (
          <div key={folder.id} className="flex items-center gap-2">
            <Input
              aria-label={`Folder ${i + 1} name`}
              wrapperClassName="flex-1"
              maxLength={30}
              value={folder.name}
              onChange={(e) => setList(list.map((f) => (f.id === folder.id ? { ...f, name: e.target.value } : f)))}
            />
            <IconButton label={`Delete folder ${folder.name}`} onClick={() => setList(list.filter((f) => f.id !== folder.id))}>
              <Trash2 size={17} />
            </IconButton>
          </div>
        ))}
        <Button
          variant="soft"
          fullWidth
          startIcon={<Plus size={16} />}
          disabled={list.length >= MAX_FOLDERS}
          onClick={() => setList([...list, { id: `f${Date.now().toString(36)}`, name: "" }])}
        >
          Add folder
        </Button>
        <p className="text-xs text-muted">Move a chat into a folder from its ⋮ menu.</p>
      </div>
    </Modal>
  );
};

export default FoldersModal;
