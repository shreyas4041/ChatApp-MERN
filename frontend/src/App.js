import React, { useEffect, useMemo, useState } from "react";
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
import {
  ThemeProvider,
  CssBaseline,
  Box,
  CircularProgress,
  Typography,
} from "@mui/material";
import { getAppTheme } from "./styles/theme";
import { loadUser, logout } from "./redux/actions/authActions";
import { initializeSocket, disconnectSocket } from "./services/socketService";
import { clearCallStateAction } from "./redux/actions/callActions";
import {
  clearNotifications,
  fetchNotifications,
} from "./redux/actions/notificationActions";

// Import ToastContainer and toast
import { ToastContainer, toast, Bounce } from "react-toastify";
import "react-toastify/dist/ReactToastify.css"; // Import the styles

import HomePage from "./pages/HomePage";
import AuthPage from "./pages/AuthPage";
import ChatPage from "./pages/ChatPage";
import ContactsPage from "./pages/ContactsPage";
import Navbar from "./components/layout/Navbar";
import ProtectedRoute from "./components/common/ProtectedRoute";
import ProfileSettings from "./pages/ProfileSettings";
import CallModal from "./components/Call/CallModal";

function App() {
  const dispatch = useDispatch();
  const themeMode = useSelector((state) => state.theme.mode);
  const {
    isAuthenticated,
    user,
    loading: authLoadingFromState,
  } = useSelector((state) => state.auth);
  const theme = useMemo(() => getAppTheme(themeMode), [themeMode]);
  const [initialLoadAttempted, setInitialLoadAttempted] = useState(false);

  useEffect(() => {
    if (isAuthenticated && user?._id) {
      initializeSocket(dispatch, user._id);

      dispatch(fetchNotifications());
    } else {
      disconnectSocket();
      dispatch(clearCallStateAction());
      dispatch(clearNotifications());
    }

    return () => {
      console.log("App Cleanup: Disconnecting socket and clearing states.");
      disconnectSocket();
      dispatch(clearCallStateAction());
      dispatch(clearNotifications());
    };
  }, [isAuthenticated, user?._id, dispatch]);

  useEffect(() => {
    const tokenInLocalStorage = localStorage.getItem("token");

    if (tokenInLocalStorage && !user && !initialLoadAttempted) {
      setInitialLoadAttempted(true);
      dispatch(loadUser());
    } else if (!tokenInLocalStorage && !initialLoadAttempted) {
      setInitialLoadAttempted(true);
      if (authLoadingFromState) {
        dispatch({ type: "AUTH_PROCESS_COMPLETE_NO_TOKEN" });
      }
    }
  }, [dispatch, user, initialLoadAttempted, authLoadingFromState]);

  useEffect(() => {
    if (isAuthenticated && user) {
      initializeSocket(dispatch, user._id);
    } else {
      disconnectSocket();
    }

    return () => {
      if (!isAuthenticated) {
        disconnectSocket();
        dispatch(clearCallStateAction());
      }
    };
  }, [isAuthenticated, user, dispatch]);

  useEffect(() => {
    const handleAuthError = (e) => {
      if (e.detail && (e.detail.status === 401 || e.detail.status === 403)) {
        console.log("Global auth error detected, logging out.");
        dispatch(logout());
        toast.error("Session expired. Please log in again.", {
          position: "top-right",
        });
      }
    };
    window.addEventListener("global-auth-error", handleAuthError);
    return () => {
      window.removeEventListener("global-auth-error", handleAuthError);
    };
  }, [dispatch]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.ctrlKey && e.key === "k") {
        e.preventDefault();
        const searchInput = document.getElementById("global-search-input");
        searchInput?.focus();
      }

      if (e.key === "Escape") {
        const activeModal = document.querySelector(
          '[role="dialog"]:not([aria-hidden="true"])',
        );
        if (activeModal) {
          const closeButton = activeModal.querySelector(
            '[aria-label="close"], [aria-label="Close"], button[class*="close"]',
          );
          if (closeButton) {
            closeButton.click();
          } else {
            const backdrop = activeModal.closest('[class*="MuiDialog"]');
            if (backdrop) {
              const closeIcon = backdrop.querySelector(
                '[class*="MuiDialogTitle"] button, [class*="MuiIconButton"]',
              );
              if (closeIcon) closeIcon.click();
            }
          }
        }
      }

      if ((e.ctrlKey || e.metaKey) && e.key === "/") {
        e.preventDefault();
        document.body.classList.toggle("debug-mode");
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const showLoader =
    (!initialLoadAttempted && localStorage.getItem("token")) ||
    (initialLoadAttempted && authLoadingFromState && !user);

  if (showLoader) {
    return (
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <Box
          display="flex"
          flexDirection="column"
          justifyContent="center"
          alignItems="center"
          minHeight="100vh"
          sx={{ backgroundColor: theme.palette.background.default }}
        >
          <CircularProgress
            size={36}
            sx={{ color: (t) => t.palette.text.secondary }}
          />
          <Typography
            variant="body2"
            sx={{
              mt: 2,
              color: (t) => t.palette.text.disabled,
              fontWeight: 500,
              letterSpacing: "0.05em",
            }}
          >
            Loading...
          </Typography>
        </Box>
      </ThemeProvider>
    );
  }

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Router>
        <Navbar />
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route
            path="/auth"
            element={
              isAuthenticated ? <Navigate to="/chat" replace /> : <AuthPage />
            }
          />

          <Route
            path="/chat"
            element={
              <ProtectedRoute isAuthenticated={isAuthenticated}>
                <ChatPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/contacts"
            element={
              <ProtectedRoute isAuthenticated={isAuthenticated}>
                <ContactsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/profile"
            element={
              <ProtectedRoute isAuthenticated={isAuthenticated}>
                <ProfileSettings />
              </ProtectedRoute>
            }
          />

          <Route
            path="*"
            element={<Navigate to={isAuthenticated ? "/chat" : "/"} replace />}
          />
        </Routes>
      </Router>
      <CallModal />
      <ToastContainer
        position="top-right"
        autoClose={5000}
        hideProgressBar={false}
        newestOnTop={false}
        closeOnClick={false}
        rtl={false}
        pauseOnFocusLoss
        draggable
        pauseOnHover
        theme={themeMode === "dark" ? "dark" : "light"}
        transition={Bounce}
      />
    </ThemeProvider>
  );
}

export default App;
