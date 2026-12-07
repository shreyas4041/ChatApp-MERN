import React, { Component } from "react";
import { Button } from "./ui";
import api from "../api";

class ErrorBoundary extends Component {
  state = { hasError: false, error: null, errorInfo: null };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    this.setState({ error, errorInfo });
    console.error("Error caught by ErrorBoundary:", error, errorInfo);
    api
      .post("/events/client", {
        level: "error",
        source: "client",
        type: "react_error_boundary",
        message: error?.message || String(error),
        stack: `${error?.stack || ""}\n${errorInfo?.componentStack || ""}`.trim(),
        path: window.location.pathname,
      })
      .catch(() => {});
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div role="alert" className="flex h-full flex-col items-center justify-center p-6 text-center">
        <h2 className="mb-1 text-lg font-semibold text-danger">Something went wrong.</h2>
        <p className="mb-4 text-sm text-muted">
          An error occurred while rendering this part of the app.
        </p>
        {process.env.NODE_ENV === "development" && (
          <pre className="mb-4 max-w-full overflow-auto rounded-xl bg-elevated p-3 text-left text-xs text-danger">
            {this.state.error?.toString()}
            {this.state.errorInfo?.componentStack}
          </pre>
        )}
        <Button onClick={this.handleRetry} aria-label="Retry rendering the component">
          Retry
        </Button>
      </div>
    );
  }
}

export default ErrorBoundary;
