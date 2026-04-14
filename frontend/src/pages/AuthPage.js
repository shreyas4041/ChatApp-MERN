import React, { useState } from "react";
import {
  Container,
  Paper,
  Tabs,
  Tab,
  Box,
  Typography,
  useTheme,
  Button,
} from "@mui/material";

import LoginForm from "../components/Auth/LoginForm";
import RegisterForm from "../components/Auth/RegisterForm";

import ChatIcon from "@mui/icons-material/Chat";

const AuthPage = () => {
  const theme = useTheme();

  const [tabIndex, setTabIndex] = useState(0);

  // const handleChange = (event, newValue) => {
  //   setTabIndex(newValue);
  // };
  const handleTabClick = (index) => {
    setTabIndex(index);
  };
  return (
    <Container
      component="main"
      maxWidth="xs"
      sx={{
        mt: { xs: 4, md: 8 },

        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        // minHeight: "calc(100vh - 64px)",
        pb: 4,
      }}
    >
      <Paper
        elevation={4}
        sx={{
          p: { xs: 3, md: 4 },
          // borderRadius: theme.shape.borderRadius,
          bgcolor: theme.palette.background.paper,
          textAlign: "center",
          width: "100%",
          maxWidth: "400px",
        }}
      >
        <Box sx={{ mb: 3 }}>
          <Box
            sx={{
              width: 60,
              height: 60,
              borderRadius: "50%",
              bgcolor: theme.palette.primary.main,
              color: theme.palette.common.white,
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              mx: "auto",
              mb: 1.5,
            }}
          >
            <ChatIcon sx={{ fontSize: 36 }} />
          </Box>
          <Typography
            variant="h5"
            gutterBottom
            sx={{ color: theme.palette.text.primary, fontWeight: "bold" }}
          >
            Welcome to ChatApp!
          </Typography>
          <Typography variant="body1" color="textSecondary">
            Sign in to your account or create a new one {/* Subtitle text */}
          </Typography>
        </Box>

        <Box
          // sx={{ borderBottom: 1, borderColor: theme.palette.divider, mb: 3 }}
          sx={{
            display: "flex",
            border: `1px solid ${theme.palette.divider}`,
            borderRadius: theme.shape.borderRadius,
            mb: 3,
            overflow: "hidden",
            width: "100%",
            maxWidth: "250px",
            mx: "auto",
          }}
        >
          <Button
            onClick={() => handleTabClick(0)}
            sx={{
              flexGrow: 1,
              borderRadius: 0,
              py: 1,
              bgcolor:
                tabIndex === 0
                  ? theme.palette.background.paper
                  : theme.palette.action.hover,

              color:
                tabIndex === 0
                  ? theme.palette.text.primary
                  : theme.palette.text.secondary,
              fontWeight:
                tabIndex === 0
                  ? theme.typography.fontWeightBold
                  : theme.typography.fontWeightRegular,
              transition: "all 0.2s ease-in-out",

              borderRight: `1px solid ${theme.palette.divider}`,

              "&:hover": {
                bgcolor:
                  tabIndex === 0
                    ? theme.palette.background.paper
                    : theme.palette.action.selected,
              },
            }}
          >
            Sign In
          </Button>
          <Button
            onClick={() => handleTabClick(1)}
            sx={{
              flexGrow: 1,
              borderRadius: 0,
              py: 1,

              bgcolor:
                tabIndex === 1
                  ? theme.palette.background.paper
                  : theme.palette.action.hover,

              color:
                tabIndex === 1
                  ? theme.palette.text.primary
                  : theme.palette.text.secondary,
              fontWeight:
                tabIndex === 1
                  ? theme.typography.fontWeightBold
                  : theme.typography.fontWeightRegular,
              transition: "all 0.2s ease-in-out",

              "&:hover": {
                bgcolor:
                  tabIndex === 1
                    ? theme.palette.background.paper
                    : theme.palette.action.selected,
              },
            }}
          >
            Sign Up
          </Button>
          {/* <Tabs
            value={tabIndex}
            onChange={handleChange}
            centered
            indicatorColor="primary"
            textColor="primary"
            sx={{
              "& .MuiTabs-indicator": { height: 3 },

              "& .MuiTab-root": {},
            }}
          >
            <Tab
              label="Sign In"
              sx={{
                textTransform: "none",
                color:
                  tabIndex === 0
                    ? theme.palette.primary.main
                    : theme.palette.text.secondary,
              }}
            />
            <Tab
              label="Sign Up"
              sx={{
                textTransform: "none",

                color:
                  tabIndex === 1
                    ? theme.palette.primary.main
                    : theme.palette.text.secondary,
              }}
            />
          </Tabs> */}
        </Box>

        <Box sx={{ mt: 0 }}>
          {tabIndex === 0 && <LoginForm />}
          {tabIndex === 1 && <RegisterForm />}{" "}
        </Box>
      </Paper>
    </Container>
  );
};

export default AuthPage;
