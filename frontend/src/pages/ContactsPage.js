// frontend/src/pages/ContactsPage.js
import React, { useEffect, useState, useCallback } from "react";
import { useSelector, useDispatch } from "react-redux";
import {
  Container,
  Paper,
  Typography,
  Box,
  List,
  ListItem,
  ListItemAvatar,
  Avatar,
  ListItemText,
  Button,
  Divider,
  Tabs,
  Tab,
  TextField,
  CircularProgress,
  IconButton,
  Tooltip,
  Alert,
  Badge,
} from "@mui/material";
import PersonAddIcon from "@mui/icons-material/PersonAdd";
import CheckIcon from "@mui/icons-material/Check";
import CloseIcon from "@mui/icons-material/Close";
import ChatIcon from "@mui/icons-material/Chat";
import CallIcon from "@mui/icons-material/Call";
import DeleteIcon from "@mui/icons-material/Delete";
import SearchIcon from "@mui/icons-material/Search";
import { styled } from "@mui/material/styles";
import {
  fetchFriends,
  fetchPendingRequests,
  sendFriendRequest,
  acceptFriendRequest,
  declineOrCancelFriendRequest,
  unfriendUser,
} from "../redux/actions/friendRequestActions";
import { getAllUsers } from "../redux/actions/userActions";
import {
  accessOrCreateConversation,
  setActiveConversation,
} from "../redux/actions/chatActions";
import { initiateCallAction } from "../redux/actions/callActions";
import { useNavigate } from "react-router-dom";
import _debounce from "lodash/debounce";
import getAvatarUrl from "../utils/avatarUtils";

const StyledBadge = styled(Badge)(({ theme, isonline }) => ({
  "& .MuiBadge-badge": {
    width: 10,
    height: 10,
    borderRadius: "50%",
    boxShadow: `0 0 0 2px ${theme.palette.background.paper}`,
    backgroundColor: isonline
      ? theme.palette.success.main
      : theme.palette.error.main, // Green for online, Red for offline
    color: isonline ? theme.palette.success.main : theme.palette.error.main,
    "&::after": {
      // Optional ripple animation for online
      position: "absolute",
      top: 0,
      left: 0,
      width: "100%",
      height: "100%",
      borderRadius: "50%",
      animation: isonline ? "ripple 1.2s infinite ease-in-out" : "none",
      border: "1px solid currentColor",
      content: '""',
    },
  },
  // Animation definition (needed if animation is used)
  "@keyframes ripple": {
    "0%": { transform: "scale(.8)", opacity: 1 },
    "100%": { transform: "scale(2.4)", opacity: 0 },
  },
}));

const formatLastSeen = (lastSeenDate) => {
  if (!lastSeenDate) return "Offline";
  // Use formatDistanceToNowStrict if you prefer "X minutes ago"
  // return `Last seen: ${formatDistanceToNowStrict(new Date(lastSeenDate), { addSuffix: true })}`;
  // Or just time
  // return `Last seen: ${new Date(lastSeenDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  return "Offline";
};

const ContactsPage = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { user: currentUser, isAuthenticated } = useSelector(
    (state) => state.auth
  );
  const {
    friends,
    pendingRequests,
    users: searchedUsers,
    loading: usersLoading,
    error: usersError,
  } = useSelector((state) => state.users);
  const friendRequestState = useSelector((state) => state.friendRequests); // If you have a separate reducer for FR state

  const [tabIndex, setTabIndex] = useState(0);
  const [searchTerm, setSearchTerm] = useState("");
  const [searchAttempted, setSearchAttempted] = useState(false); // To show "No users found" only after a search

  // Memoized debounced search function
  const debouncedSearch = useCallback(
    _debounce((keyword) => {
      if (keyword.trim() !== "") {
        dispatch(getAllUsers(keyword));
        setSearchAttempted(true);
      } else {
        dispatch({ type: "GET_USERS_SUCCESS", payload: [] });
        setSearchAttempted(false);
      }
    }, 500),
    [dispatch]
  );

  useEffect(() => {
    if (isAuthenticated) {
      dispatch(fetchFriends());
      dispatch(fetchPendingRequests());
    }
  }, [dispatch, isAuthenticated]);

  useEffect(() => {
    debouncedSearch(searchTerm);
    return () => {
      debouncedSearch.cancel();
    };
  }, [searchTerm, debouncedSearch]);

  const handleTabChange = (event, newValue) => {
    setTabIndex(newValue);
    if (newValue !== 2) {
      setSearchTerm("");
      setSearchAttempted(false);
      dispatch({ type: "GET_USERS_SUCCESS", payload: [] });
    }
  };

  const handleSendRequest = (receiverId) => {
    dispatch(sendFriendRequest(receiverId))
      .then(() => {
        if (searchTerm) dispatch(getAllUsers(searchTerm));
        dispatch(fetchPendingRequests());
      })
      .catch((err) => console.error("Failed to send friend request", err));
  };

  const handleAcceptRequest = (requestId) => {
    dispatch(acceptFriendRequest(requestId));
  };

  const handleDeclineRequest = (requestId) => {
    dispatch(declineOrCancelFriendRequest(requestId));
  };

  const handleUnfriend = (friendId) => {
    if (window.confirm("Are you sure you want to unfriend this user?")) {
      dispatch(unfriendUser(friendId));
    }
  };

  const handleStartChat = async (friend) => {
    // Ensure `accessOrCreateConversation` returns the conversation object or a promise that resolves to it
    try {
      const conversation = await dispatch(
        accessOrCreateConversation(friend._id)
      );
      if (conversation && conversation._id) {
        // Check if conversation is valid
        // setActiveConversation should handle joining socket room and fetching messages
        dispatch(setActiveConversation(conversation));
        navigate("/chat");
      } else {
        console.error("Failed to access or create conversation.");
        // Handle error, e.g., show a notification
      }
    } catch (error) {
      console.error("Error starting chat:", error);
    }
  };

  const handleInitiateCall = (friend) => {
    dispatch(initiateCallAction(friend, currentUser));
    navigate("/chat"); // Navigate to chat page where call UI will be handled
  };

  // Filter out users who are already friends or have pending requests with the current user from search results
  const getFilteredSearchedUsers = useCallback(() => {
    // Memoize this filtering logic
    if (!searchedUsers || !currentUser || !friends || !pendingRequests)
      return [];
    const currentUserStringId = currentUser._id.toString();
    const friendIds = new Set(friends.map((f) => f._id.toString()));
    const pendingUserIds = new Set(
      pendingRequests
        .map((p) => {
          if (p.sender?._id.toString() === currentUserStringId)
            return p.receiver?._id.toString();
          if (p.receiver?._id.toString() === currentUserStringId)
            return p.sender?._id.toString();
          return null;
        })
        .filter(Boolean)
    );

    return searchedUsers.filter(
      (user) =>
        user._id.toString() !== currentUserStringId &&
        !friendIds.has(user._id.toString()) &&
        !pendingUserIds.has(user._id.toString())
    );
  }, [searchedUsers, currentUser, friends, pendingRequests]);

  const finalSearchedUsers = getFilteredSearchedUsers();

  const renderPendingRequests = () => (
    <List dense sx={{ width: "100%", bgcolor: "background.paper", p: 0 }}>
      {friendRequestState?.loading && (
        <CircularProgress sx={{ display: "block", margin: "20px auto" }} />
      )}
      {!friendRequestState?.loading && pendingRequests.length === 0 && (
        <Typography sx={{ p: 2, textAlign: "center" }}>
          No pending requests.
        </Typography>
      )}

      {pendingRequests
        .filter(
          (req) =>
            req.receiver._id === currentUser._id && req.status === "pending"
        )
        .map((req) => (
          <ListItem
            key={req._id}
            divider
            secondaryAction={
              <Box>
                <Tooltip title="Accept Request">
                  <IconButton
                    size="small"
                    variant="contained"
                    color="success"
                    onClick={() => handleAcceptRequest(req._id)}
                    sx={{ mr: 1 }}
                  >
                    <CheckIcon />
                  </IconButton>
                </Tooltip>
                <Tooltip title="Decline Request">
                  <IconButton
                    size="small"
                    variant="outlined"
                    color="error"
                    onClick={() => handleDeclineRequest(req._id)}
                  >
                    <CloseIcon />
                  </IconButton>
                </Tooltip>
              </Box>
            }
          >
            <ListItemAvatar>
              <Avatar
                src={getAvatarUrl(req.sender?.avatar)}
                alt={req.sender?.username}
                sx={{ width: 40, height: 40 }}
              />{" "}
              {/* Use getAvatarUrl */}
            </ListItemAvatar>
            <ListItemText
              primary={req.sender.username}
              secondary="Wants to be your friend"
            />
          </ListItem>
        ))}
      {pendingRequests
        .filter(
          (req) =>
            req.sender._id === currentUser._id && req.status === "pending"
        )
        .map((req) => (
          <ListItem
            key={req._id}
            divider
            secondaryAction={
              <Button
                size="small"
                variant="outlined"
                color="warning"
                onClick={() => handleDeclineRequest(req._id)}
              >
                Cancel Request
              </Button>
            }
          >
            <ListItemAvatar>
              <Avatar
                src={getAvatarUrl(req.receiver?.avatar)}
                alt={req.receiver?.username}
                sx={{ width: 40, height: 40 }}
              />
            </ListItemAvatar>
            <ListItemText
              primary={req.receiver.username}
              secondary="Request sent"
            />
          </ListItem>
        ))}
    </List>
  );

  const renderFriendsList = () => (
    <List dense sx={{ width: "100%", bgcolor: "background.paper", p: 0 }}>
      {/* ... (same as before) ... */}
      {usersLoading && (friends || []).length === 0 && (
        <Box sx={{ display: "flex", justifyContent: "center", p: 2 }}>
          <CircularProgress size={24} />
        </Box>
      )}
      {!usersLoading && (!friends || []).length === 0 && (
        <Typography sx={{ p: 2, textAlign: "center", color: "text.secondary" }}>
          No friends yet. Find some!
        </Typography>
      )}
      {(friends || []).map((friend) => {
        const friendOnlineInfo = (searchedUsers || []).find(
          (u) => u._id === friend._id
        );
        const isOnline = friendOnlineInfo
          ? friendOnlineInfo.online || false
          : friend.online || false;

        return (
          <ListItem
            key={friend._id}
            divider
            sx={{
              py: 1.5,
              px: 2,
              "&:hover": { bgcolor: "action.hover" },
            }}
            secondaryAction={
              <Box>
                <Tooltip title="Chat">
                  <IconButton
                    edge="end"
                    color="primary"
                    onClick={() => handleStartChat(friend)}
                    size="small"
                  >
                    <ChatIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
                <Tooltip title="Call">
                  <IconButton
                    edge="end"
                    color="primary"
                    onClick={() => handleInitiateCall(friend)}
                    size="small"
                    sx={{ ml: 1 }}
                  >
                    <CallIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
                <Tooltip title="Unfriend">
                  <IconButton
                    edge="end"
                    color="error"
                    onClick={() => handleUnfriend(friend._id)}
                    size="small"
                    sx={{ ml: 1 }}
                  >
                    <DeleteIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Box>
            }
          >
            <ListItemAvatar sx={{ minWidth: 48 }}>
              <StyledBadge
                overlap="circular"
                anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
                variant="dot"
                isonline={isOnline ? 1 : 0}
              >
                <Avatar
                  src={getAvatarUrl(friend.avatar)}
                  alt={friend.username}
                  sx={{ width: 40, height: 40 }}
                />{" "}
              </StyledBadge>
            </ListItemAvatar>
            <ListItemText
              primary={friend.username}
              secondary={isOnline ? "Online" : formatLastSeen(friend.lastSeen)} // Show "Online" or Last Seen
            />
          </ListItem>
        );
      })}
    </List>
  );

  const renderFindFriends = () => (
    <Box sx={{ p: 2, bgcolor: "background.paper" }}>
      {" "}
      <TextField
        fullWidth
        label="Search by username or email"
        variant="outlined"
        size="small"
        value={searchTerm}
        onChange={(e) => setSearchTerm(e.target.value)}
        sx={{ mb: 2 }}
        InputProps={{
          endAdornment: (
            <IconButton
              onClick={() => debouncedSearch(searchTerm)}
              size="small"
            >
              <SearchIcon />
            </IconButton>
          ),
        }}
      />
      {usersError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {usersError}
        </Alert>
      )}
      {usersLoading && (
        <Box sx={{ display: "flex", justifyContent: "center", p: 2 }}>
          <CircularProgress size={24} />
        </Box>
      )}
      {!usersLoading &&
        searchTerm.trim() !== "" &&
        searchAttempted &&
        finalSearchedUsers.length === 0 && (
          <Typography
            sx={{ textAlign: "center", color: "text.secondary", mt: 2 }}
          >
            No users found matching your search.
          </Typography>
        )}
      <List dense sx={{ width: "100%", bgcolor: "background.paper", p: 0 }}>
        {" "}
        {(finalSearchedUsers || []).map((user) => {
          const userOnlineInfo = (searchedUsers || []).find(
            (u) => u._id === user._id
          );
          const isOnline = userOnlineInfo
            ? userOnlineInfo.online || false
            : user.online || false;

          return (
            <ListItem
              key={user._id}
              divider
              sx={{ py: 1.5, px: 2, "&:hover": { bgcolor: "action.hover" } }}
              secondaryAction={
                <Button
                  variant="contained"
                  size="small"
                  startIcon={<PersonAddIcon fontSize="small" />}
                  onClick={() => handleSendRequest(user._id)}
                >
                  Add Friend
                </Button>
              }
            >
              <ListItemAvatar sx={{ minWidth: 48 }}>
                <StyledBadge
                  overlap="circular"
                  anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
                  variant="dot"
                  isonline={isOnline ? 1 : 0}
                >
                  <Avatar
                    src={getAvatarUrl(user.avatar)}
                    alt={user.username}
                    sx={{ width: 40, height: 40 }}
                  />{" "}
                </StyledBadge>
              </ListItemAvatar>
              <ListItemText primary={user.username} secondary={user.email} />
            </ListItem>
          );
        })}
      </List>
    </Box>
  );

  return (
    <Container maxWidth="md" sx={{ mt: 4, mb: 4, borderRadius: "0px" }}>
      <Paper
        elevation={0}
        sx={{
          borderRadius: (theme) => theme.shape.borderRadius,
          borderRadius: "0px",
        }}
      >
        {" "}
        <Tabs
          value={tabIndex}
          onChange={handleTabChange}
          centered
          variant="fullWidth"
          indicatorColor="primary"
          textColor="primary"
          sx={{ borderBottom: (theme) => `1px solid ${theme.palette.divider}` }}
        >
          <Tab label={`My Friends (${friends?.length || 0})`} />
          <Tab
            label={`Requests (${
              (pendingRequests || []).filter((p) => p.status === "pending")
                .length || 0
            })`}
          />
          <Tab label="Find People" />
        </Tabs>
        <Box sx={{ width: "100%" }}>
          {tabIndex === 0 && renderFriendsList()}
          {tabIndex === 1 && renderPendingRequests()}
          {tabIndex === 2 && renderFindFriends()}
        </Box>
      </Paper>
    </Container>
  );
};

export default ContactsPage;
