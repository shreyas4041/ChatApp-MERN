import React, { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { register } from "../../redux/actions/authActions";
import {
  TextField,
  Button,
  Box,
  Typography,
  CircularProgress,
  useTheme,
  Grid,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
} from "@mui/material";

const RegisterForm = () => {
  const dispatch = useDispatch();
  const theme = useTheme();

  const { loading, error } = useSelector((state) => state.auth);

  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    username: "",
    email: "",
    password: "",
    confirmPassword: "",
    gender: "",
  });

  const [validationError, setValidationError] = useState("");

  const {
    firstName,
    lastName,
    username,
    email,
    password,
    confirmPassword,
    gender,
  } = formData;

  const onChange = (e) =>
    setFormData({ ...formData, [e.target.name]: e.target.value });

  const onSubmit = (e) => {
    e.preventDefault();

    if (password !== confirmPassword) {
      setValidationError("Passwords do not match");
      return;
    }
    setValidationError("");

    dispatch(
      register({ firstName, lastName, username, email, password, gender })
    );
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
      <Grid container spacing={2} sx={{ mb: 2 }}>
        {" "}
        <Grid item xs={12} sm={6}>
          <TextField
            margin="none"
            required
            fullWidth
            id="firstName"
            label="First Name"
            name="firstName"
            autoComplete="given-name"
            autoFocus
            value={firstName}
            onChange={onChange}
            variant="outlined"
            size="small"
            error={!!hasBackendError("firstName")}
            helperText={hasBackendError("firstName") ? error : null}
          />
        </Grid>
        <Grid item xs={12} sm={6}>
          <TextField
            margin="none"
            required
            fullWidth
            id="lastName"
            label="Last Name"
            name="lastName"
            autoComplete="family-name"
            value={lastName}
            onChange={onChange}
            variant="outlined"
            size="small"
            error={!!hasBackendError("lastName")}
            helperText={hasBackendError("lastName") ? error : null}
          />
        </Grid>
      </Grid>{" "}
      <TextField
        margin="normal"
        required
        fullWidth
        id="username"
        label="Username"
        name="username"
        autoComplete="username"
        value={username}
        onChange={onChange}
        variant="outlined"
        size="small"
        sx={{ mb: 2 }}
        error={!!hasBackendError("username")}
        helperText={hasBackendError("username") ? error : null}
      />
      <TextField
        margin="normal"
        required
        fullWidth
        id="email"
        label="Email Address"
        name="email"
        autoComplete="email"
        value={email}
        onChange={onChange}
        variant="outlined"
        size="small"
        sx={{ mb: 2 }}
        error={!!hasBackendError("email")}
        helperText={hasBackendError("email") ? error : null}
      />
      <TextField
        margin="normal"
        required
        fullWidth
        name="password"
        label="Create a password"
        type="password"
        id="password"
        value={password}
        onChange={onChange}
        variant="outlined"
        size="small"
        sx={{ mb: 2 }}
        error={!!hasBackendError("password")}
        helperText={hasBackendError("password") ? error : null}
      />
      <TextField
        margin="normal"
        required
        fullWidth
        name="confirmPassword"
        label="Confirm Password"
        type="password"
        id="confirmPassword"
        value={confirmPassword}
        onChange={onChange}
        variant="outlined"
        size="small"
        sx={{ mb: 2 }}
        error={!!validationError}
        helperText={validationError}
      />
      <FormControl fullWidth margin="normal" size="small" sx={{ mb: 2 }}>
        <InputLabel id="gender-label">Gender</InputLabel>{" "}
        <Select
          labelId="gender-label"
          id="gender"
          name="gender"
          value={gender}
          label="Gender"
          onChange={onChange}
          variant="outlined"
          error={!!hasBackendError("gender")}
        >
          <MenuItem value="">
            <em>Select Gender</em>
          </MenuItem>
          <MenuItem value="Male">Male</MenuItem>
          <MenuItem value="Female">Female</MenuItem>
          <MenuItem value="Other">Other</MenuItem>
          <MenuItem value="Prefer not to say">Prefer not to say</MenuItem>
        </Select>
        {hasBackendError("gender") && (
          <Typography color="error" variant="caption" sx={{ ml: 1.5, mt: 0.5 }}>
            {error}
          </Typography>
        )}
      </FormControl>
      {error &&
        typeof error === "string" &&
        !(
          hasBackendError("firstName") ||
          hasBackendError("lastName") ||
          hasBackendError("username") ||
          hasBackendError("email") ||
          hasBackendError("password") ||
          hasBackendError("gender")
        ) && (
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
        Sign Up
      </Button>
    </Box>
  );
};

export default RegisterForm;
