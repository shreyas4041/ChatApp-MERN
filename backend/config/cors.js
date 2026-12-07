const config = require("./index");

// Browsers only get CORS access from FRONTEND_URL (comma separated list).
// Without it we allow any origin outside production so local dev keeps working.
const buildCorsOrigin = () => {
  if (config.allowedOrigins.length > 0) return config.allowedOrigins;
  if (config.isProduction) {
    console.warn("FRONTEND_URL is not set: all cross-origin requests will be blocked.");
    return false;
  }
  return true;
};

module.exports = { buildCorsOrigin };
