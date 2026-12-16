import React, { useState } from "react";
import { useDispatch } from "react-redux";
import { ArrowLeft, AtSign, KeyRound, Lock, Smartphone } from "lucide-react";
import { toast } from "react-toastify";
import { confirmPasswordReset, requestPasswordReset } from "../../redux/actions/authActions";
import { Alert, Button, Input } from "../ui";

const ForgotPasswordForm = ({ initialEmail = "", initialCode = "", onDone }) => {
  const dispatch = useDispatch();
  const [step, setStep] = useState(initialCode ? "reset" : "request");
  const [identifier, setIdentifier] = useState(initialEmail);
  const [code, setCode] = useState(initialCode);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [devPreview, setDevPreview] = useState(null);

  const looksLikePhone = /^\+?[\d\s().-]+$/.test(identifier.trim());

  const requestCode = async (e) => {
    e.preventDefault();
    if (!identifier.trim()) return;
    setLoading(true);
    setError("");
    setInfo("");
    try {
      const data = await dispatch(requestPasswordReset(identifier));
      setInfo(data.message);
      if (data.devResetCode) {
        setDevPreview(data);
        setCode(data.devResetCode);
      }
      setStep("reset");
    } catch (err) {
      setError(err.response?.data?.message || "Could not send reset code.");
    } finally {
      setLoading(false);
    }
  };

  const submitReset = async (e) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      return setError("Password must be at least 6 characters.");
    }
    if (newPassword !== confirmPassword) {
      return setError("Passwords do not match.");
    }
    setLoading(true);
    setError("");
    try {
      const data = await dispatch(
        confirmPasswordReset({
          identifier: identifier.trim(),
          code: code.trim(),
          newPassword,
        }),
      );
      toast.success(data.message || "Password updated!");
      onDone?.();
    } catch (err) {
      setError(err.response?.data?.message || "Could not reset password.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {error && <Alert>{error}</Alert>}
      {info && <Alert tone="success">{info}</Alert>}
      {devPreview?.devResetCode && (
        <Alert tone="info">
          Dev mode (no SMTP configured): your reset code for{" "}
          <strong>{devPreview.devEmail}</strong> is{" "}
          <strong className="font-mono tracking-wider">{devPreview.devResetCode}</strong>.
        </Alert>
      )}

      {step === "request" ? (
        <form onSubmit={requestCode} className="flex flex-col gap-4">
          <Input
            label="Email or mobile number"
            autoFocus
            required
            placeholder="you@example.com or +919876543210"
            startIcon={looksLikePhone ? <Smartphone size={17} /> : <AtSign size={17} />}
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
          />
          <Button type="submit" size="lg" fullWidth loading={loading} disabled={!identifier.trim()}>
            Send reset code
          </Button>
        </form>
      ) : (
        <form onSubmit={submitReset} className="flex flex-col gap-4">
          <Input
            label="Email or mobile number"
            required
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
          />
          <Input
            label="6-digit reset code"
            required
            placeholder="123456"
            startIcon={<KeyRound size={17} />}
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          <Input
            label="New password"
            type="password"
            required
            autoComplete="new-password"
            startIcon={<Lock size={17} />}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
          <Input
            label="Confirm new password"
            type="password"
            required
            autoComplete="new-password"
            startIcon={<Lock size={17} />}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
          <Button
            type="submit"
            size="lg"
            fullWidth
            loading={loading}
            disabled={!identifier.trim() || !code.trim() || !newPassword}
          >
            Reset password
          </Button>
          <button
            type="button"
            onClick={() => setStep("request")}
            className="text-center text-xs font-semibold text-accent hover:underline"
          >
            Request a new code
          </button>
        </form>
      )}

      {onDone && (
        <button
          type="button"
          onClick={onDone}
          className="inline-flex items-center justify-center gap-1.5 text-sm font-semibold text-muted hover:text-ink"
        >
          <ArrowLeft size={15} /> Back to log in
        </button>
      )}
    </div>
  );
};

export default ForgotPasswordForm;
