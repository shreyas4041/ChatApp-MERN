import React, { useState } from "react";
import { useSelector, useDispatch } from "react-redux";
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
  IconButton,
  Typography,
  Box,
  TextField,
  CircularProgress,
  Divider,
  Tooltip,
} from "@mui/material";
import EditIcon from "@mui/icons-material/Edit";
import PersonAddIcon from "@mui/icons-material/PersonAdd";
import ExitToAppIcon from "@mui/icons-material/ExitToApp";
import RemoveCircleOutlineIcon from "@mui/icons-material/RemoveCircleOutline";
import AddMemberModal from "./AddMemberModal";
import {
  renameGroupAction,
  removeUserFromGroup,
} from "../../redux/actions/chatActions";
import { fetchFriends } from "../../redux/actions/friendRequestActions";
import getAvatarUrl from "../../utils/avatarUtils";
import CheckIcon from "@mui/icons-material/Check";

const GroupInfoModal = ({ open, onClose, conversation, currentUser }) => {
  const dispatch = useDispatch();
  const allFriends = useSelector((state) => state.users.friends);

  const [isEditingName, setIsEditingName] = useState(false);
  const [newGroupName, setNewGroupName] = useState(conversation.name);
  const [isAddMemberModalOpen, setAddMemberModalOpen] = useState(false);
  const [loadingAction, setLoadingAction] = useState(null);

  const isAdmin = currentUser._id === conversation.admin?._id;

  React.useEffect(() => {
    if (open) {
      setNewGroupName(conversation.name);
      setIsEditingName(false);
      dispatch(fetchFriends());
    }
  }, [open, conversation.name, dispatch]);

  const handleRenameToggle = () => {
    if (isEditingName) {
      if (newGroupName.trim() && newGroupName !== conversation.name) {
        setLoadingAction("rename");
        dispatch(renameGroupAction(conversation._id, newGroupName.trim()))
          .then(() => setIsEditingName(false))
          .catch((err) =>
            alert(`Error renaming group: ${err.message || "Failed"}`)
          )
          .finally(() => setLoadingAction(null));
      } else {
        setIsEditingName(false);
        setNewGroupName(conversation.name);
      }
    } else {
      setIsEditingName(true);
    }
  };

  const handleOpenAddMemberModal = () => setAddMemberModalOpen(true);
  const handleCloseAddMemberModal = () => setAddMemberModalOpen(false);

  const handleRemoveMember = (memberId) => {
    if (window.confirm("Are you sure you want to remove this member?")) {
      setLoadingAction(`remove_${memberId}`);
      dispatch(removeUserFromGroup(conversation._id, memberId))
        .catch((err) =>
          alert(`Error removing member: ${err.message || "Failed"}`)
        )
        .finally(() => setLoadingAction(null));
    }
  };

  const handleLeaveGroup = () => {
    if (window.confirm("Are you sure you want to leave this group?")) {
      setLoadingAction("leave");
      dispatch(removeUserFromGroup(conversation._id, currentUser._id))
        .then(() => onClose())
        .catch((err) =>
          alert(`Error leaving group: ${err.message || "Failed"}`)
        )
        .finally(() => setLoadingAction(null));
    }
  };

  const handleDeleteGroup = () => {
    if (
      window.confirm(
        `Are you sure you want to delete "${conversation.name}"? This action cannot be undone.`
      )
    ) {
      setLoadingAction("delete");
      // Assuming you have a deleteGroupAction
      // dispatch(deleteGroupAction(conversation._id))
      //   .then(() => {
      //     dispatch(clearActiveConversation()); // Clear active convo state
      //     onClose(); // Close modal
      //   })
      //   .catch((err) => alert(`Error deleting group: ${err.response?.data?.message || err.message || "Failed"}`))
      //   .finally(() => setLoadingAction(null));
      alert("Delete Group functionality not fully implemented."); // Placeholder
      setLoadingAction(null);
    }
  };

  return (
    <>
      <Dialog
        open={open}
        onClose={onClose}
        maxWidth="xs"
        fullWidth
        scroll="paper"
      >
        <DialogTitle
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            pb: isEditingName ? 1 : 2,
            borderBottom: (theme) => `1px solid ${theme.palette.divider}`,
          }}
        >
          {isEditingName && isAdmin ? (
            <TextField
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              size="small"
              variant="standard"
              fullWidth
              autoFocus
              onBlur={handleRenameToggle}
              onKeyPress={(e) => e.key === "Enter" && handleRenameToggle()}
              sx={{ mr: 1 }}
              InputProps={{ disableUnderline: true }}
            />
          ) : (
            <Typography variant="h6" noWrap title={conversation.name}>
              {conversation.name}
            </Typography>
          )}
          {isAdmin && (
            <Tooltip title={isEditingName ? "Save Name" : "Rename Group"}>
              <span>
                <IconButton
                  onClick={handleRenameToggle}
                  size="small"
                  disabled={
                    loadingAction === "rename" ||
                    (isEditingName && newGroupName.trim() === "")
                  }
                >
                  {loadingAction === "rename" ? (
                    <CircularProgress size={20} color="inherit" />
                  ) : isEditingName ? (
                    <CheckIcon fontSize="small" />
                  ) : (
                    <EditIcon fontSize="small" />
                  )}
                </IconButton>
              </span>
            </Tooltip>
          )}
        </DialogTitle>
        <DialogContent dividers>
          <Box
            sx={{
              mb: 2,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <Typography variant="subtitle1">
              Members ({conversation?.members?.length || 0})
            </Typography>
            {isAdmin && (
              <Button
                startIcon={<PersonAddIcon />}
                onClick={handleOpenAddMemberModal}
                size="small"
                variant="outlined"
              >
                Add
              </Button>
            )}
          </Box>
          <List dense sx={{ maxHeight: 300, overflowY: "auto" }}>
            {(conversation?.members || []).map((member) => (
              <ListItem
                key={member._id}
                secondaryAction={
                  isAdmin && member._id !== currentUser?._id ? (
                    <Tooltip title="Remove member">
                      <span>
                        <IconButton
                          edge="end"
                          onClick={() => handleRemoveMember(member._id)}
                          size="small"
                          disabled={loadingAction === `remove_${member._id}`}
                        >
                          {loadingAction === `remove_${member._id}` ? (
                            <CircularProgress size={18} color="inherit" />
                          ) : (
                            <RemoveCircleOutlineIcon color="error" />
                          )}
                        </IconButton>
                      </span>
                    </Tooltip>
                  ) : null
                }
              >
                <ListItemAvatar>
                  <Avatar
                    src={getAvatarUrl(member.avatar)}
                    alt={member.username}
                  />{" "}
                </ListItemAvatar>
                <ListItemText
                  primary={member.username}
                  secondary={
                    member._id === conversation?.admin?._id ? "Admin" : null
                  }
                />
              </ListItem>
            ))}
          </List>

          <Divider sx={{ my: 2 }} />

          <Box
            sx={{
              display: "flex",
              flexDirection: "column",
              gap: 2,
            }}
          >
            {!isAdmin && (
              <Button
                fullWidth
                variant="outlined"
                color="error"
                startIcon={<ExitToAppIcon />}
                onClick={handleLeaveGroup}
                disabled={loadingAction === "leave"}
              >
                {loadingAction === "leave" ? (
                  <CircularProgress size={24} color="inherit" />
                ) : (
                  "Leave Group"
                )}
              </Button>
            )}
            {isAdmin && (
              <Button
                fullWidth
                variant="outlined"
                color="error"
                startIcon={<RemoveCircleOutlineIcon />}
                onClick={handleDeleteGroup}
                disabled={loadingAction === "delete"}
              >
                {loadingAction === "delete" ? (
                  <CircularProgress size={24} color="inherit" />
                ) : (
                  "Delete Group"
                )}
              </Button>
            )}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} color="primary">
            Close
          </Button>
        </DialogActions>
      </Dialog>
      {isAdmin && (
        <AddMemberModal
          open={isAddMemberModalOpen}
          onClose={handleCloseAddMemberModal}
          conversation={conversation}
          allFriends={allFriends}
        />
      )}
    </>
  );
};

export default GroupInfoModal;
