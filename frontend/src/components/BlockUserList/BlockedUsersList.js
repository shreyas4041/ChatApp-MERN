import React, { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { ShieldOff, X } from "lucide-react";
import { fetchBlockedUsers, unblockUser } from "../../redux/actions/userActions";
import { Avatar, Button, EmptyState, IconButton } from "../ui";

const BlockedUsersList = ({ onClose }) => {
  const dispatch = useDispatch();
  const details = useSelector((state) => state.users.blockedProfiles);

  useEffect(() => {
    dispatch(fetchBlockedUsers());
  }, [dispatch]);

  const handleUnblock = (user) => {
    dispatch(unblockUser(user._id));
  };

  return (
    <div role="dialog" aria-label="Blocked users" className="flex h-full flex-col bg-surface">
      <div className="flex items-center justify-between border-b border-line px-5 py-4">
        <h2 className="text-lg font-semibold text-ink">Blocked users</h2>
        <IconButton size="sm" label="Close" onClick={onClose}>
          <X size={18} />
        </IconButton>
      </div>

      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto p-3">
        {details.length === 0 ? (
          <EmptyState icon={<ShieldOff size={24} />} title="No blocked users">
            People you block can't message or call you.
          </EmptyState>
        ) : (
          <ul className="flex flex-col">
            {details.map((user) => (
              <li key={user._id} className="flex items-center gap-3 rounded-2xl p-2.5 hover:bg-elevated">
                <Avatar src={user.avatar} name={user.username} size={44} />
                <span className="flex-1 truncate font-semibold text-ink">{user.username}</span>
                <Button size="sm" variant="outline" onClick={() => handleUnblock(user)}>
                  Unblock
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

export default BlockedUsersList;
