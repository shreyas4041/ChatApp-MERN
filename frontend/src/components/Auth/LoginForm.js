import React, { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { AtSign, Eye, EyeOff, Lock, Smartphone } from "lucide-react";
import { login } from "../../redux/actions/authActions";
import { Alert, Button, IconButton, Input } from "../ui";

const LoginForm = ({ onForgotPassword }) => {
  const dispatch = useDispatch();
  const { loading, error } = useSelector((state) => state.auth);

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // The icon follows what is being typed: a number or an email.
  const looksLikePhone = /^\+?[\d\s().-]+$/.test(identifier.trim());

  const onSubmit = (e) => {
    e.preventDefault();
    dispatch(login({ identifier: identifier.trim(), password }));
  };

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {error && typeof error === "string" && <Alert>{error}</Alert>}

      <Input
        label="Email or mobile number"
        name="identifier"
        autoFocus
        required
        autoComplete="username"
        autoCapitalize="none"
        placeholder="you@example.com or +919876543210"
        startIcon={looksLikePhone ? <Smartphone size={17} /> : <AtSign size={17} />}
        value={identifier}
        onChange={(e) => setIdentifier(e.target.value)}
      />

      <Input
        label="Password"
        name="password"
        required
        type={showPassword ? "text" : "password"}
        autoComplete="current-password"
        placeholder="Your password"
        startIcon={<Lock size={17} />}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        endAdornment={
          <IconButton
            size="sm"
            label={showPassword ? "Hide password" : "Show password"}
            onClick={() => setShowPassword((v) => !v)}
          >
            {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
          </IconButton>
        }
      />

      {onForgotPassword && (
        <div className="-mt-1 flex justify-end">
          <button
            type="button"
            onClick={onForgotPassword}
            className="text-xs font-semibold text-accent hover:underline"
          >
            Forgot password?
          </button>
        </div>
      )}

      <Button
        type="submit"
        size="lg"
        fullWidth
        loading={loading}
        disabled={!identifier.trim() || !password}
        className="mt-1"
      >
        Log in
      </Button>
    </form>
  );
};

export default LoginForm;
