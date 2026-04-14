import React, { useState } from "react";
import { useDispatch } from "react-redux";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  List,
  ListItem,
  ListItemAvatar,
  Avatar,
  ListItemText,
  Checkbox,
  Typography,
  Box,
  CircularProgress,
} from "@mui/material";
import { createGroupChat } from "../../redux/actions/chatActions";

const CreateGroupModal = ({ open, onClose, friends, currentUser }) => {
  const dispatch = useDispatch();
  const [groupName, setGroupName] = useState("");
  const [selectedMembers, setSelectedMembers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleToggleMember = (userId) => {
    setSelectedMembers((prev) =>
      prev.includes(userId)
        ? prev.filter((id) => id !== userId)
        : [...prev, userId]
    );
  };

  const handleSubmit = async () => {
    if (!groupName.trim()) {
      setError("Group name is required.");
      return;
    }
    if (selectedMembers.length === 0) {
      setError("Please select at least one member for the group.");
      return;
    }
    setError("");
    setLoading(true);
    const groupData = {
      name: groupName,
      members: selectedMembers, // Backend will add current user as admin
      // groupAvatar: 'URL_IF_ANY' // Add avatar upload later if needed
    };
    try {
      await dispatch(createGroupChat(groupData));
      handleCloseModal();
    } catch (e) {
      setError(e.message || "Failed to create group.");
    } finally {
      setLoading(false);
    }
  };

  const handleCloseModal = () => {
    setGroupName("");
    setSelectedMembers([]);
    setError("");
    onClose();
  };

  return (
    <Dialog open={open} onClose={handleCloseModal} maxWidth="xs" fullWidth>
      <DialogTitle>Create New Group</DialogTitle>
      <DialogContent>
        <TextField
          autoFocus
          margin="dense"
          label="Group Name"
          type="text"
          fullWidth
          variant="standard"
          value={groupName}
          onChange={(e) => setGroupName(e.target.value)}
          error={!!error && error.includes("name")}
        />
        <Typography variant="subtitle1" sx={{ mt: 2, mb: 1 }}>
          Select Members:
        </Typography>
        <Box
          sx={{
            maxHeight: 200,
            overflowY: "auto",
            border: "1px solid #ccc",
            borderRadius: 1,
          }}
        >
          {friends && friends.length > 0 ? (
            <List dense>
              {friends.map((friend) => (
                <ListItem
                  key={friend._id}
                  dense
                  button
                  onClick={() => handleToggleMember(friend._id)}
                >
                  <ListItemAvatar>
                    <Avatar src={friend.avatar} alt={friend.username} />
                  </ListItemAvatar>
                  <ListItemText primary={friend.username} />
                  <Checkbox
                    edge="end"
                    checked={selectedMembers.includes(friend._id)}
                    tabIndex={-1}
                    disableRipple
                  />
                </ListItem>
              ))}
            </List>
          ) : (
            <Typography
              sx={{ p: 2, textAlign: "center", color: "text.secondary" }}
            >
              No friends to add. Add friends first.
            </Typography>
          )}
        </Box>
        {error && (
          <Typography color="error" sx={{ mt: 1 }}>
            {error}
          </Typography>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={handleCloseModal} disabled={loading}>
          Cancel
        </Button>
        <Button
          onClick={handleSubmit}
          variant="contained"
          disabled={
            loading || !groupName.trim() || selectedMembers.length === 0
          }
        >
          {loading ? <CircularProgress size={24} /> : "Create Group"}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default CreateGroupModal;
