import { toast } from "react-toastify";

// Runs an API call; on failure shows the server's message and returns null.
export const attempt = async (call, fallback = "Something went wrong.") => {
  try {
    return await call();
  } catch (err) {
    toast.error(err.response?.data?.message || fallback);
    return null;
  }
};
