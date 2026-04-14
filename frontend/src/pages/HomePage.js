import React from "react";
import { Link as RouterLink } from "react-router-dom";
import { useSelector } from "react-redux";
import { Container, Typography, Button, Box, Paper, Grid } from "@mui/material";
import ChatIcon from "@mui/icons-material/Chat";
import VideoCallIcon from "@mui/icons-material/VideoCall";
import GroupIcon from "@mui/icons-material/Group";
import SecurityIcon from "@mui/icons-material/Security";
import EmojiEmotionsIcon from "@mui/icons-material/EmojiEmotions";

const HomePage = () => {
  const { isAuthenticated, user } = useSelector((state) => state.auth);

  return (
    <Container maxWidth="md" sx={{ textAlign: "center", mt: 4 }}>
      <Paper
        elevation={0}
        sx={{
          p: { xs: 3, md: 6 },
        }}
      >
        <Typography variant="h3" component="h1" gutterBottom sx={{ fontWeight: 700 }}>
          Welcome to ChatApp!
        </Typography>
        <Typography variant="h6" color="textSecondary" paragraph>
          Connect and chat with your friends in real-time. Fast, secure, and feature-rich messaging.
        </Typography>

        {!isAuthenticated && (
          <Box sx={{ mb: 4, mt: 2 }}>
            <Grid container spacing={2} justifyContent="center">
              <Grid item xs={6} sm={3}>
                <Box sx={{ textAlign: "center", p: 2 }}>
                  <ChatIcon sx={{ fontSize: 40, color: "primary.main", mb: 1 }} />
                  <Typography variant="body2">Instant Messaging</Typography>
                </Box>
              </Grid>
              <Grid item xs={6} sm={3}>
                <Box sx={{ textAlign: "center", p: 2 }}>
                  <VideoCallIcon sx={{ fontSize: 40, color: "primary.main", mb: 1 }} />
                  <Typography variant="body2">Video Calls</Typography>
                </Box>
              </Grid>
              <Grid item xs={6} sm={3}>
                <Box sx={{ textAlign: "center", p: 2 }}>
                  <GroupIcon sx={{ fontSize: 40, color: "primary.main", mb: 1 }} />
                  <Typography variant="body2">Group Chats</Typography>
                </Box>
              </Grid>
              <Grid item xs={6} sm={3}>
                <Box sx={{ textAlign: "center", p: 2 }}>
                  <SecurityIcon sx={{ fontSize: 40, color: "primary.main", mb: 1 }} />
                  <Typography variant="body2">End-to-End Encrypted</Typography>
                </Box>
              </Grid>
            </Grid>
          </Box>
        )}

        {isAuthenticated && user ? (
          <Box>
            <Typography variant="h5" gutterBottom>
              Hello, {user.username}!
            </Typography>
            <Typography variant="body1" color="textSecondary" paragraph>
              Ready to chat? Your friends are waiting for you.
            </Typography>
            <Button
              component={RouterLink}
              to="/chat"
              variant="contained"
              color="primary"
              size="large"
              sx={{ mr: 2 }}
            >
              Go to Chat
            </Button>
            <Button
              component={RouterLink}
              to="/contacts"
              variant="outlined"
              color="primary"
              size="large"
            >
              Find Friends
            </Button>
          </Box>
        ) : (
          <Box>
            <Button
              component={RouterLink}
              to="/auth"
              variant="contained"
              color="primary"
              size="large"
              sx={{ mr: 2 }}
            >
              Login / Register
            </Button>
          </Box>
        )}
      </Paper>
    </Container>
  );
};

export default HomePage;
