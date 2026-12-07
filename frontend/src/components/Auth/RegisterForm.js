import React, { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { AtSign, Eye, EyeOff, Lock, Mail, Smartphone } from "lucide-react";
import { register } from "../../redux/actions/authActions";
import { Alert, Button, IconButton, Input, Select } from "../ui";

const PHONE_PATTERN = /^\+?[\d\s().-]{7,20}$/;

const RegisterForm = () => {
  const dispatch = useDispatch();
  const { loading, error } = useSelector((state) => state.auth);

  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    username: "",
    email: "",
    phone: "",
    gender: "",
    password: "",
    confirmPassword: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [validationError, setValidationError] = useState("");

  const onChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const onSubmit = (e) => {
    e.preventDefault();

    if (form.password.length < 6) {
      return setValidationError("Password must be at least 6 characters.");
    }
    if (form.password !== form.confirmPassword) {
      return setValidationError("Passwords do not match.");
    }
    if (form.phone && !PHONE_PATTERN.test(form.phone.trim())) {
      return setValidationError(
        "Enter the mobile number with country code, e.g. +919876543210.",
      );
    }
    setValidationError("");

    const { confirmPassword, ...payload } = form;
    dispatch(register({ ...payload, phone: form.phone.trim() }));
  };

  const message = validationError || (typeof error === "string" ? error : "");

  return (
    <form onSubmit={onSubmit} noValidate className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {message && <Alert className="sm:col-span-2">{message}</Alert>}

      <Input label="First name" name="firstName" required autoComplete="given-name" value={form.firstName} onChange={onChange} />
      <Input label="Last name" name="lastName" required autoComplete="family-name" value={form.lastName} onChange={onChange} />
      <Input wrapperClassName="sm:col-span-2" label="Username" name="username" startIcon={<AtSign size={17} />} required autoComplete="username" value={form.username} onChange={onChange} />
      <Input wrapperClassName="sm:col-span-2" label="Email" name="email" startIcon={<Mail size={17} />} type="email" required autoComplete="email" value={form.email} onChange={onChange} />
      <Input
        label="Mobile number (optional)"
        name="phone"
        type="tel"
        startIcon={<Smartphone size={17} />}
        autoComplete="tel"
        placeholder="+919876543210"
        hint="With country code. You can log in with it."
        value={form.phone}
        onChange={onChange}
      />
      <Select label="Gender" name="gender" value={form.gender} onChange={onChange}>
        <option value="">Prefer not to say</option>
        <option value="male">Male</option>
        <option value="female">Female</option>
        <option value="other">Other</option>
      </Select>
      <Input
        label="Password"
        name="password"
        required
        type={showPassword ? "text" : "password"}
        autoComplete="new-password"
        startIcon={<Lock size={17} />}
        hint="At least 6 characters."
        value={form.password}
        onChange={onChange}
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
      <Input
        label="Confirm password"
        name="confirmPassword"
        required
        type={showPassword ? "text" : "password"}
        autoComplete="new-password"
        startIcon={<Lock size={17} />}
        hint={
          form.confirmPassword
            ? form.confirmPassword === form.password
              ? "Passwords match."
              : "Passwords don't match yet."
            : undefined
        }
        value={form.confirmPassword}
        onChange={onChange}
      />

      <Button type="submit" size="lg" loading={loading} className="mt-1 sm:col-span-2">
        Create account
      </Button>
    </form>
  );
};

export default RegisterForm;
