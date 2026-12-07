import React from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useSelector } from "react-redux";
import { Spinner } from "../ui";

// Works both as a wrapper (<ProtectedRoute>children</ProtectedRoute>) and as a
// layout route that renders nested routes through <Outlet />.
const ProtectedRoute = ({ children }) => {
  const { isAuthenticated, loading } = useSelector((state) => state.auth);
  const location = useLocation();

  if (loading) {
    return (
      <div className="app-viewport grid place-items-center text-accent">
        <Spinner size={32} />
      </div>
    );
  }

  if (!isAuthenticated) {
    // Remember where they were going (e.g. a meeting link) so login can return there.
    return <Navigate to="/auth" replace state={{ from: location }} />;
  }

  return children || <Outlet />;
};

export default ProtectedRoute;
