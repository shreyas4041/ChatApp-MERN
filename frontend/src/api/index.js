import axios from "axios";
import store from "../redux/store"; // To get token

export const API_URL = process.env.REACT_APP_API_URL || "/api";
// export const API_URL = "http://192.168.3.34:5555/api" || "/api";

const api = axios.create({
  baseURL: API_URL,
  // headers: {
  //   "Content-Type": "application/json",
  // },
});

api.interceptors.request.use(
  (config) => {
    const token = store.getState().auth.token;
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    // Correct conditional Content-Type setting:
    if (config.data instanceof FormData) {
      // delete config.headers['Content-Type'];
    } else if (
      config.method &&
      config.method.toLowerCase() !== "get" &&
      !(config.headers && config.headers["Content-Type"])
    ) {
      config.headers["Content-Type"] = "application/json";
    }

    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Add response interceptor for auth errors
api.interceptors.response.use(
  (response) => response,
  (error) => {
    // Only 401 means the session/token is invalid. 403 is a business rule
    // ("you blocked this user", "admin only"...), and a 401 from the login or
    // register form just means wrong credentials.
    const requestUrl = error.config?.url || "";
    const isCredentialRequest =
      requestUrl.includes("/auth/login") ||
      requestUrl.includes("/auth/register");
    const hadToken = Boolean(error.config?.headers?.Authorization);

    if (
      error.response &&
      error.response.status === 401 &&
      hadToken &&
      !isCredentialRequest
    ) {
      console.error(
        "API Interceptor: Auth Error - ",
        error.response.status,
        error.response.data?.message
      );
      const event = new CustomEvent("global-auth-error", {
        detail: {
          status: error.response.status,
          message: error.response.data?.message || "Authentication failed",
        },
      });
      window.dispatchEvent(event);
    }
    return Promise.reject(error);
  }
);
export default api;
