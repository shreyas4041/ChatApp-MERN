import React from "react";
import { Modal } from "./Modal";
import Button from "./Button";

// "Are you sure?" dialog. Pass confirm = null to keep it closed.
// confirm: { title, message, label, run }
const ConfirmDialog = ({ confirm, onClose }) => (
  <Modal
    open={Boolean(confirm)}
    onClose={onClose}
    title={confirm?.title}
    size="sm"
    mobileFull={false}
    footer={
      <>
        <Button variant="ghost" onClick={onClose}>
          Keep
        </Button>
        <Button
          variant="danger"
          onClick={() => {
            confirm.run();
            onClose();
          }}
        >
          {confirm?.label}
        </Button>
      </>
    }
  >
    <p className="text-sm leading-relaxed text-muted">{confirm?.message}</p>
  </Modal>
);

export default ConfirmDialog;
