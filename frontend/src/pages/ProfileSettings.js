import React, { useState, useRef, useEffect, useCallback } from "react";
import { useSelector, useDispatch } from "react-redux";
import {
  Avatar,
  Button,
  IconButton,
  Typography,
  Box,
  CircularProgress,
  Alert,
  Tooltip,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Switch,
  FormControlLabel,
  Divider,
  List,
  ListItem,
  ListItemText,
  ListItemSecondaryAction,
} from "@mui/material";
import EditIcon from "@mui/icons-material/Edit";
import DarkModeIcon from "@mui/icons-material/DarkMode";
import LightModeIcon from "@mui/icons-material/LightMode";
import LanguageIcon from "@mui/icons-material/Language";
import NotificationsIcon from "@mui/icons-material/Notifications";
import SecurityIcon from "@mui/icons-material/Security";
import HelpIcon from "@mui/icons-material/Help";
import { updateUserProfile } from "../redux/actions/userActions";
import { toggleTheme } from "../redux/actions/themeActions";
import { useNavigate } from "react-router-dom";
import { API_URL } from "../api";

const getAvatarUrl = (avatarDbValue) => {
  const backendBaseUrl =
    API_URL?.replace("/api", "") || "http://localhost:8080";

  if (!avatarDbValue) {
    return `${backendBaseUrl}/uploads/default.jpg`;
  }

  if (avatarDbValue.startsWith("/uploads/")) {
    return `${backendBaseUrl}${avatarDbValue}`;
  }

  if (avatarDbValue === "default.jpg") {
    return `${backendBaseUrl}/uploads/default.jpg`;
  }

  if (
    avatarDbValue.startsWith("http://") ||
    avatarDbValue.startsWith("https://")
  ) {
    return avatarDbValue;
  }

  console.warn("Unexpected avatar path format:", avatarDbValue);
  return `${backendBaseUrl}/uploads/default.jpg`;
};

const ProfileSettings = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { user, profileLoading, profileError, profileUpdated } = useSelector(
    (state) => state.auth
  );
  const { mode: themeMode } = useSelector((state) => state.theme);

  const [username, setUsername] = useState(user?.username || "");
  const [email, setEmail] = useState(user?.email || "");
  const [language, setLanguage] = useState(localStorage.getItem("language") || "en");
  const [notifications, setNotifications] = useState(
    localStorage.getItem("notifications") !== "false"
  );
  const [selectedFile, setSelectedFile] = useState(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (profileUpdated) {
      setSelectedFile(null);
    }
  }, [profileUpdated, dispatch]);

  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (file) setSelectedFile(file);
    if (e.target) e.target.value = null;
  };

  const handleUpload = async () => {
    const formData = new FormData();

    if (selectedFile) {
      formData.append("avatar", selectedFile);
    }

    formData.append("username", username);
    formData.append("email", email);

    dispatch(updateUserProfile(formData));
  };

  const handleThemeToggle = () => {
    dispatch(toggleTheme());
  };

  const handleLanguageChange = (lang) => {
    setLanguage(lang);
    localStorage.setItem("language", lang);
  };

  const handleNotificationToggle = () => {
    const newValue = !notifications;
    setNotifications(newValue);
    localStorage.setItem("notifications", newValue.toString());
  };

  if (!user) {
    return <CircularProgress />;
  }

  const avatarSrc = getAvatarUrl(user.avatar);

  return (
    <Box sx={{ maxWidth: 500, mx: "auto", mt: 0, p: 2, textAlign: "center" }}>
      <Typography variant="h5" gutterBottom>
        Settings
      </Typography>
      {profileError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {profileError}
        </Alert>
      )}
      <Box sx={{ position: "relative", display: "inline-block", mb: 2 }}>
        <Avatar
          src={selectedFile ? URL.createObjectURL(selectedFile) : avatarSrc}
          alt={user.username}
          sx={{ width: 120, height: 120 }}
        />
        <Tooltip title="Change profile picture">
          <IconButton
            onClick={() => fileInputRef.current?.click()}
            sx={{
              position: "absolute",
              bottom: 0,
              right: 0,
              backgroundColor: "rgba(255,255,255,0.8)",
              "&:hover": {
                backgroundColor: "rgba(255,255,255,1)",
              },
            }}
            size="small"
          >
            <EditIcon />
          </IconButton>
        </Tooltip>
        <input
          type="file"
          ref={fileInputRef}
          style={{ display: "none" }}
          onChange={handleFileSelect}
          accept="image/*"
        />
      </Box>
      {selectedFile && (
        <Typography variant="subtitle2" sx={{ mb: 1 }}>
          Selected File: {selectedFile.name}
        </Typography>
      )}
      <TextField
        label="Email"
        type="email"
        fullWidth
        margin="normal"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        variant="outlined"
        size="small"
        disabled
      />
      <TextField
        label="Username"
        type="text"
        fullWidth
        margin="normal"
        value={username}
        onChange={(e) => setUsername(e.target.value)}
        variant="outlined"
        size="small"
      />
      <Button
        variant="contained"
        color="primary"
        onClick={handleUpload}
        disabled={
          profileLoading ||
          (!selectedFile &&
            username === user?.username &&
            email === user?.email)
        }
        startIcon={
          profileLoading ? <CircularProgress size={20} color="inherit" /> : null
        }
        sx={{ mt: 2 }}
      >
        Update Profile
      </Button>

      <Divider sx={{ my: 3 }} />

      <Box sx={{ textAlign: "left" }}>
        <Typography variant="h6" gutterBottom sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <LightModeIcon /> Appearance
        </Typography>
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", py: 1 }}>
          <Typography>Dark Mode</Typography>
          <Switch checked={themeMode === "dark"} onChange={handleThemeToggle} />
        </Box>
      </Box>

      <Divider sx={{ my: 3 }} />

      <Box sx={{ textAlign: "left" }}>
        <Typography variant="h6" gutterBottom sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <LanguageIcon /> Language
        </Typography>
        <FormControl fullWidth size="small">
          <InputLabel>Select Language</InputLabel>
          <Select
            value={language}
            label="Select Language"
            onChange={(e) => handleLanguageChange(e.target.value)}
          >
            <MenuItem value="en">English</MenuItem>
            <MenuItem value="es">Español</MenuItem>
            <MenuItem value="fr">Français</MenuItem>
            <MenuItem value="de">Deutsch</MenuItem>
            <MenuItem value="hi">हिन्दी</MenuItem>
            <MenuItem value="zh">中文</MenuItem>
          </Select>
        </FormControl>
      </Box>

      <Divider sx={{ my: 3 }} />

      <Box sx={{ textAlign: "left" }}>
        <Typography variant="h6" gutterBottom sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <NotificationsIcon /> Notifications
        </Typography>
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", py: 1 }}>
          <Typography>Push Notifications</Typography>
          <Switch checked={notifications} onChange={handleNotificationToggle} />
        </Box>
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", py: 1 }}>
          <Typography>Message Preview</Typography>
          <Switch defaultChecked />
        </Box>
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", py: 1 }}>
          <Typography>Sound</Typography>
          <Switch defaultChecked />
        </Box>
      </Box>

      <Divider sx={{ my: 3 }} />

      <Box sx={{ textAlign: "left" }}>
        <Typography variant="h6" gutterBottom sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <SecurityIcon /> Privacy
        </Typography>
        <List dense>
          <ListItem>
            <ListItemText primary="Read receipts" secondary="Let others know when you've read their messages" />
            <ListItemSecondaryAction>
              <Switch defaultChecked />
            </ListItemSecondaryAction>
          </ListItem>
          <ListItem>
            <ListItemText primary="Online status" secondary="Show when you're online" />
            <ListItemSecondaryAction>
              <Switch defaultChecked />
            </ListItemSecondaryAction>
          </ListItem>
          <ListItem>
            <ListItemText primary="Last seen" secondary="Show last seen time" />
            <ListItemSecondaryAction>
              <Switch defaultChecked />
            </ListItemSecondaryAction>
          </ListItem>
        </List>
      </Box>

      <Divider sx={{ my: 3 }} />

      <Box sx={{ textAlign: "left" }}>
        <Typography variant="h6" gutterBottom sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <HelpIcon /> Help & Support
        </Typography>
        <List dense>
          <ListItem button>
            <ListItemText primary="FAQ" />
          </ListItem>
          <ListItem button>
            <ListItemText primary="Contact Support" />
          </ListItem>
          <ListItem button>
            <ListItemText primary="Privacy Policy" />
          </ListItem>
          <ListItem button>
            <ListItemText primary="Terms of Service" />
          </ListItem>
          <ListItem button>
            <ListItemText primary="About App" />
          </ListItem>
        </List>
      </Box>
    </Box>
  );
};

export default ProfileSettings;
