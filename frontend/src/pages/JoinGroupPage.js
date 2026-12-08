import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useDispatch } from "react-redux";
import { Users } from "lucide-react";
import { toast } from "react-toastify";
import { joinGroupByInvite, previewGroupInvite } from "../redux/actions/chatActions";
import { Alert, Avatar, Button, Spinner } from "../components/ui";

const JoinGroupPage = () => {
  const { inviteCode } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();

  const [preview, setPreview] = useState(null);
  const [error, setError] = useState("");
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    dispatch(previewGroupInvite(inviteCode)).then(({ preview: data, error: err }) => {
      if (data) setPreview(data);
      else setError(err || "Invite link is invalid or expired.");
    });
  }, [dispatch, inviteCode]);

  const handleJoin = async () => {
    setJoining(true);
    const { conversation: data, error: err } = await dispatch(joinGroupByInvite(inviteCode));
    if (data) {
      toast.success(`Joined "${data.name}"!`);
      navigate("/chat", { replace: true });
    } else {
      setError(err || "Could not join group.");
      setJoining(false);
    }
  };

  return (
    <div className="app-viewport grid place-items-center bg-canvas p-6">
      <div className="w-full max-w-md rounded-3xl border border-line bg-surface p-8 text-center shadow-soft">
        {error ? (
          <>
            <Alert className="mb-5">{error}</Alert>
            <Button fullWidth onClick={() => navigate("/chat")}>
              Go to chats
            </Button>
          </>
        ) : !preview ? (
          <div className="grid place-items-center py-8">
            <Spinner size={32} />
          </div>
        ) : (
          <>
            <div className="mx-auto mb-4 w-fit">
              <Avatar src={preview.groupAvatar} name={preview.name} size={84} icon={<Users size={34} />} />
            </div>
            <h1 className="text-2xl font-bold text-ink">{preview.name}</h1>
            <p className="mb-6 mt-1 text-sm text-muted">
              {preview.memberCount} {preview.memberCount === 1 ? "member" : "members"}
              {preview.isChannel && preview.isGuestInvite ? " · Single-channel guest invite" : ""}
            </p>
            <Button fullWidth size="lg" loading={joining} onClick={handleJoin}>
              {preview.isMember
                ? preview.isChannel
                  ? "Open channel"
                  : "Open group chat"
                : preview.isChannel
                  ? "Join channel as guest"
                  : "Join group"}
            </Button>
          </>
        )}
      </div>
    </div>
  );
};

export default JoinGroupPage;
