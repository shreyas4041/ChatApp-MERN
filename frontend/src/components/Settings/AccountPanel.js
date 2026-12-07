import React, { useState } from "react";
import { useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import { Download, Trash2 } from "lucide-react";
import { deleteMyAccount, exportMyData } from "../../redux/actions/userActions";
import { Button, Input, Modal } from "../ui";

const AccountPanel = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [downloading, setDownloading] = useState(false);
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [deleting, setDeleting] = useState(false);

  const close = () => {
    setOpen(false);
    setPassword("");
  };

  const remove = async (e) => {
    e.preventDefault();
    setDeleting(true);
    const ok = await dispatch(deleteMyAccount(password));
    setDeleting(false);
    if (ok) navigate("/auth");
  };

  return (
    <div className="flex flex-col gap-8">
      <section>
        <h2 className="text-lg font-semibold text-ink">Download my data</h2>
        <p className="mb-4 text-sm text-muted">
          A JSON file with your profile, friends, chats and the messages you sent.
        </p>
        <Button
          variant="soft"
          loading={downloading}
          startIcon={<Download size={17} />}
          onClick={async () => {
            setDownloading(true);
            await dispatch(exportMyData());
            setDownloading(false);
          }}
        >
          Download
        </Button>
      </section>

      <section className="rounded-2xl border border-danger/40 p-4">
        <h2 className="text-lg font-semibold text-danger">Delete account</h2>
        <p className="mb-4 text-sm text-muted">
          Your profile, friends and devices are removed and you cannot log in again. This cannot be undone.
        </p>
        <Button variant="danger-soft" startIcon={<Trash2 size={17} />} onClick={() => setOpen(true)}>
          Delete my account
        </Button>
      </section>

      <Modal open={open} onClose={close} title="Delete your account?" size="sm" mobileFull={false}>
        <form onSubmit={remove} className="space-y-4">
          <p className="text-sm text-muted">Enter your password to confirm.</p>
          <Input
            label="Password"
            name="delete-password"
            type="password"
            autoComplete="current-password"
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={close}>
              Keep my account
            </Button>
            <Button type="submit" variant="danger" loading={deleting} disabled={!password}>
              Delete forever
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default AccountPanel;
