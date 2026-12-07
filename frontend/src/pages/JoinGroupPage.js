import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useDispatch } from "react-redux";
import { Users } from "lucide-react";
import { toast } from "react-toastify";
import api from "../api";
import { CREATE_GROUP_SUCCESS } from "../redux/types";
import { setActiveConversation } from "../redux/actions/chatActions";
import { Alert, Avatar, Button, Spinner } from "../components/ui";

const JoinGroupPage = () => {
  const { inviteCode } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();

  const [preview, setPreview] = useState(null);
  const [error, setError] = useState("");
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    api
      .get(`/conversations/invite/${encodeURIComponent(inviteCode)}`)
      .then(({ data }) => setPreview(data))
      .catch((err) => setError(err.response?.data?.message || "Invite link is invalid or expired."));
  }, [inviteCode]);

  const handleJoin = async () => {
    setJoining(true);
    try {
      const { data } = await api.post(`/conversations/invite/${encodeURIComponent(inviteCode)}/join`);
      dispatch({ type: CREATE_GROUP_SUCCESS, payload: data });
      dispatch(setActiveConversation(data));
      toast.success(`Joined "${data.name}"!`);
      navigate("/chat", { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || "Could not join group.");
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
            </p>
            <Button fullWidth size="lg" loading={joining} onClick={handleJoin}>
              {preview.isMember ? "Open group chat" : "Join group"}
            </Button>
          </>
        )}
      </div>
    </div>
  );
};

export default JoinGroupPage;
