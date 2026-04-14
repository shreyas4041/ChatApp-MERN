import { API_URL } from "../api";

const getAvatarUrl = (avatarDbValue) => {
  const backendBaseUrl =
    API_URL?.replace("/api", "") || "http://localhost:8080";

  if (!avatarDbValue) {
    // Fallback if avatarDbValue is somehow null or undefined (shouldn't happen)
    return `${backendBaseUrl}/uploads/default.jpg`; // Fallback
  }

  // Now all cases use full backend URL to avoid confusion with relative frontend URLs
  if (avatarDbValue.startsWith("/uploads/")) {
    // If uploaded from backend
    return `${backendBaseUrl}${avatarDbValue}`; //  e.g., "http://localhost:8080/uploads/photos/xyz.jpg"
  }

  if (avatarDbValue === "default.jpg") {
    // Legacy check
    return `${backendBaseUrl}/uploads/default.jpg`; // Ensure this serves from backend ALWAYS
  }

  // Assume it's an absolute URL (e.g., social provider, but not likely for chat app)
  if (
    avatarDbValue.startsWith("http://") ||
    avatarDbValue.startsWith("https://")
  ) {
    return avatarDbValue; // It's already a full URL, no need to touch
  }

  console.warn("Unexpected avatar path format:", avatarDbValue);
  return `${backendBaseUrl}/uploads/default.jpg`; // Fallback if unknown.
};

export default getAvatarUrl;
