import React, { useState, useEffect, useMemo } from "react";
import { useDispatch } from "react-redux";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  List,
  ListItem,
  ListItemAvatar,
  Avatar,
  ListItemText,
  Checkbox,
  Typography,
  Box,
  TextField,
  CircularProgress,
} from "@mui/material";
import { addUserToGroup } from "../../redux/actions/chatActions";
import getAvatarUrl from "../../utils/avatarUtils";

const AddMemberModal = ({ open, onClose, conversation, allFriends }) => {
  const dispatch = useDispatch();
  const [selectedUserIds, setSelectedUserIds] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [filteredFriends, setFilteredFriends] = useState([]);
  const [loading, setLoading] = useState(false);

  const currentMemberIds = useMemo(
    () => conversation?.members?.map((m) => m._id) || [],
    [conversation?.members]
  );

  useEffect(() => {
    if (open) {
      const friendsToFilter = allFriends || [];
      const availableFriends = friendsToFilter.filter(
        (friend) =>
          !currentMemberIds.includes(friend._id) &&
          friend.username.toLowerCase().includes(searchTerm.toLowerCase())
      );
      setFilteredFriends(availableFriends);
    } else {
      setSearchTerm("");
      setSelectedUserIds([]);
      setFilteredFriends([]);
    }
  }, [open, allFriends, currentMemberIds, searchTerm]);

  const handleToggleMember = (userId) => {
    setSelectedUserIds((prev) =>
      prev.includes(userId)
        ? prev.filter((id) => id !== userId)
        : [...prev, userId]
    );
  };

  const handleAddMembers = async () => {
    if (selectedUserIds.length === 0) return;
    setLoading(true);
    try {
      for (const userId of selectedUserIds) {
        await dispatch(addUserToGroup(conversation._id, userId));
      }
      onClose();
    } catch (err) {
      alert(
        `Error adding members: ${
          err.response?.data?.message || err.message || "Failed"
        }`
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle
        sx={{
          borderBottom: (theme) => `1px solid ${theme.palette.divider}`,
        }}
      >
        Add Members to "{conversation?.name || "Group"}"{" "}
      </DialogTitle>
      <DialogContent>
        <TextField
          autoFocus
          margin="dense"
          label="Search Friends"
          type="text"
          fullWidth
          variant="outlined"
          size="small"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          sx={{ mb: 2 /* Adjusted margin */ }}
        />
        <Typography variant="subtitle2" sx={{ mb: 1 }}>
          Available Friends ({filteredFriends.length}):
        </Typography>
        <Box
          sx={{
            maxHeight: 200,
            overflowY: "auto",
            border: (theme) => `1px solid ${theme.palette.divider}`,
            borderRadius: (theme) => theme.shape.borderRadius,
          }}
        >
          {/* Check filteredFriends array */}
          {filteredFriends.length > 0 ? (
            <List dense sx={{ p: 0 }}>
              {" "}
              {filteredFriends.map((friend) => (
                <ListItem
                  key={friend._id}
                  dense
                  button
                  onClick={() => handleToggleMember(friend._id)}
                  sx={{ px: 1.5 /* Add horizontal padding */ }}
                >
                  <ListItemAvatar
                    sx={{ minWidth: 40 /* Adjust avatar area width */ }}
                  >
                    <Avatar
                      src={getAvatarUrl(friend.avatar)}
                      alt={friend.username}
                      sx={{ width: 32, height: 32 }}
                    />{" "}
                    {/* Use getAvatarUrl */}
                  </ListItemAvatar>
                  <ListItemText primary={friend.username} />
                  <Checkbox
                    edge="end"
                    checked={selectedUserIds.includes(friend._id)}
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
              {searchTerm.trim() === ""
                ? "No friends to add."
                : "No friends found matching search."}
            </Typography>
          )}
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={loading}>
          Cancel
        </Button>
        <Button
          onClick={handleAddMembers}
          variant="contained"
          disabled={loading || selectedUserIds.length === 0}
          startIcon={
            loading ? <CircularProgress size={24} color="inherit" /> : null
          }
        >
          Add ({selectedUserIds.length})
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default AddMemberModal;
