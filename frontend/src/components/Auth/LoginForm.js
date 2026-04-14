import React, { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { login } from "../../redux/actions/authActions";
import {
  TextField,
  Button,
  Box,
  Typography,
  CircularProgress,
  useTheme,
} from "@mui/material";

const LoginForm = () => {
  const dispatch = useDispatch();
  const theme = useTheme();

  const { loading, error } = useSelector((state) => state.auth);

  const [formData, setFormData] = useState({ email: "", password: "" });

  const { email, password } = formData;

  const onChange = (e) =>
    setFormData({ ...formData, [e.target.name]: e.target.value });

  const onSubmit = (e) => {
    e.preventDefault();
    dispatch(login({ email, password }));
  };

  const hasBackendError = (fieldName) => {
    return (
      error &&
      typeof error === "string" &&
      error.toLowerCase().includes(fieldName.toLowerCase())
    );
  };

  return (
    <Box component="form" onSubmit={onSubmit} noValidate sx={{ width: "100%" }}>
      <TextField
        margin="normal"
        required
        fullWidth
        id="email"
        label="Email Address"
        name="email"
        autoComplete="email"
        autoFocus
        value={email}
        onChange={onChange}
        error={!!hasBackendError("email")}
        helperText={hasBackendError("email") ? error : null}
        variant="outlined"
        size="small"
        sx={{ mb: 2 }}
      />
      <TextField
        margin="normal"
        required
        fullWidth
        name="password"
        label="Password"
        type="password"
        id="password"
        autoComplete="current-password"
        value={password}
        onChange={onChange}
        error={!!hasBackendError("password")}
        helperText={hasBackendError("password") ? error : null}
        variant="outlined"
        size="small"
        sx={{ mb: 2 }}
      />
      {error &&
        typeof error === "string" &&
        !(hasBackendError("email") || hasBackendError("password")) && (
          <Typography color="error" variant="body2" sx={{ mt: 1 }}>
            {error}
          </Typography>
        )}
      <Button
        type="submit"
        fullWidth
        variant="contained"
        color="primary"
        sx={{ mt: 2, mb: 1 }}
        disabled={loading}
        startIcon={
          loading ? <CircularProgress size={20} color="inherit" /> : null
        }
      >
        Sign In
      </Button>
    </Box>
  );
};

export default LoginForm;
