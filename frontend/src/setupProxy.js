const { createProxyMiddleware } = require("http-proxy-middleware");

const target =
  process.env.REACT_APP_PROXY_TARGET ||
  (process.env.REACT_APP_API_URL
    ? process.env.REACT_APP_API_URL.replace(/\/api\/?$/, "")
    : "http://localhost:5555");

module.exports = function (app) {
  app.use(
    ["/api", "/uploads", "/socket.io"],
    createProxyMiddleware({
      target,
      changeOrigin: true,
      ws: true,
    }),
  );
};
