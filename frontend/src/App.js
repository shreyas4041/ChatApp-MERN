import React, { Suspense, lazy, useEffect, useState } from "react";
import { MotionConfig } from "framer-motion";
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
  useLocation,
} from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
import { Spinner } from "./components/ui";
import { loadUser, forceLogout } from "./redux/actions/authActions";
import { syncSystemTheme } from "./redux/actions/themeActions";
import { initializeSocket, disconnectSocket } from "./services/socketService";
import { clearCallStateAction } from "./redux/actions/callActions";
import { fetchUnseenMissedCount } from "./redux/actions/callHistoryActions";
import { fetchPendingRequests } from "./redux/actions/friendRequestActions";
import {
  clearNotifications,
  fetchNotifications,
} from "./redux/actions/notificationActions";

import { ToastContainer, toast, Bounce } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";

import HomePage from "./pages/HomePage";
import AuthPage from "./pages/AuthPage";
import ChatPage from "./pages/ChatPage";
import ContactsPage from "./pages/ContactsPage";
import ProfileSettings from "./pages/ProfileSettings";
import CallsPage from "./pages/CallsPage";
import JoinGroupPage from "./pages/JoinGroupPage";
import ActivityPage from "./pages/ActivityPage";
import AppShell from "./components/layout/AppShell";
import ProtectedRoute from "./components/common/ProtectedRoute";
import CallModal from "./components/Call/CallModal";
import { fetchWorkspaces } from "./redux/actions/workspaceActions";
import { fetchStories } from "./redux/actions/storyActions";

// Loaded only when first opened, so the app starts faster.
const MeetingsPage = lazy(() => import("./pages/MeetingsPage"));
const MeetingRoomPage = lazy(() => import("./pages/MeetingRoomPage"));
const AdminPage = lazy(() => import("./pages/AdminPage"));

const PageLoader = () => (
  <div className="grid min-h-0 flex-1 place-items-center text-accent">
    <Spinner size={32} />
  </div>
);
const Lazy = ({ children }) => <Suspense fallback={<PageLoader />}>{children}</Suspense>;

// After logging in, go back to the page that required it (e.g. a meeting link).
const PostLoginRedirect = () => {
  const location = useLocation();
  const from = location.state?.from;
  return <Navigate to={from ? `${from.pathname}${from.search || ""}` : "/chat"} replace />;
};

function App() {
  const dispatch = useDispatch();
  const { mode: themeMode, accent } = useSelector((state) => state.theme);
  const {
    isAuthenticated,
    user,
    loading: authLoadingFromState,
  } = useSelector((state) => state.auth);
  const [initialLoadAttempted, setInitialLoadAttempted] = useState(false);

  // Follow the OS light/dark setting while the preference is "system".
  useEffect(() => {
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => dispatch(syncSystemTheme());
    query.addEventListener?.("change", onChange);
    return () => query.removeEventListener?.("change", onChange);
  }, [dispatch]);

  // Tailwind reads `.dark` and `data-accent` on <html>; the colour tokens in
  // index.css do the rest.
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", themeMode === "dark");
    root.dataset.accent = accent;
    root.style.colorScheme = themeMode;

    // Tint the mobile browser chrome to match the active theme.
    const canvas = getComputedStyle(root).getPropertyValue("--canvas").trim();
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", `rgb(${canvas.split(" ").join(",")})`);
  }, [themeMode, accent]);

  useEffect(() => {
    if (isAuthenticated && user?._id) {
      initializeSocket(dispatch, user._id);
      dispatch(fetchNotifications());
      dispatch(fetchUnseenMissedCount());
      dispatch(fetchPendingRequests()); // badge on "People"
      dispatch(fetchWorkspaces());
      dispatch(fetchStories());
    } else {
      disconnectSocket();
      dispatch(clearCallStateAction());
      dispatch(clearNotifications());
    }

    return () => {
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
    const handleAuthError = (e) => {
      // Ignore stray 401s that arrive after we already logged out.
      if (e.detail?.status === 401 && localStorage.getItem("token")) {
        dispatch(forceLogout());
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

  const showLoader =
    (!initialLoadAttempted && localStorage.getItem("token")) ||
    (initialLoadAttempted && authLoadingFromState && !user);

  if (showLoader) {
    return (
      <div className="app-viewport grid place-items-center text-accent">
        <Spinner size={36} />
      </div>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <Router>
        <Routes>
          <Route
            path="/"
            element={
              isAuthenticated ? <Navigate to="/chat" replace /> : <HomePage />
            }
          />
          <Route
            path="/auth"
            element={isAuthenticated ? <PostLoginRedirect /> : <AuthPage />}
          />
          <Route
            path="/reset-password"
            element={isAuthenticated ? <Navigate to="/profile" replace /> : <AuthPage initialMode="forgot" />}
          />

          {/* Everything below needs a logged-in user and shares the app shell. */}
          <Route
            element={
              <ProtectedRoute>
                <AppShell />
              </ProtectedRoute>
            }
          >
            <Route path="/chat" element={<ChatPage />} />
            <Route path="/calls" element={<CallsPage />} />
            <Route path="/meetings" element={<Lazy><MeetingsPage /></Lazy>} />
            <Route path="/activity" element={<ActivityPage />} />
            <Route path="/contacts" element={<ContactsPage />} />
            <Route path="/profile" element={<ProfileSettings />} />
            <Route path="/admin" element={<Lazy><AdminPage /></Lazy>} />
          </Route>

          {/* The meeting room is full-screen, so it sits outside the app shell. */}
          <Route
            path="/meet/:code"
            element={
              <ProtectedRoute>
                <Lazy>
                  <MeetingRoomPage />
                </Lazy>
              </ProtectedRoute>
            }
          />
          <Route
            path="/join/:inviteCode"
            element={
              <ProtectedRoute>
                <JoinGroupPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="*"
            element={<Navigate to={isAuthenticated ? "/chat" : "/"} replace />}
          />
        </Routes>
        <CallModal />
      </Router>
      <ToastContainer
        position="top-right"
        autoClose={4000}
        hideProgressBar
        newestOnTop
        closeOnClick
        pauseOnFocusLoss
        draggable
        pauseOnHover
        theme={themeMode === "dark" ? "dark" : "light"}
        transition={Bounce}
      />
    </MotionConfig>
  );
}

export default App;
