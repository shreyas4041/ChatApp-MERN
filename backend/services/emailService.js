const net = require("net");
const tls = require("tls");
const config = require("../config");

/**
 * Lightweight zero-dependency SMTP client (supports implicit TLS on port 465
 * or plain/STARTTLS on port 587/25). When SMTP_HOST is not configured, logs
 * the message cleanly so local development works without an email server.
 */
const isSmtpConfigured = () =>
  Boolean(process.env.SMTP_HOST && process.env.SMTP_FROM);

const readSmtpResponse = (socket) =>
  new Promise((resolve, reject) => {
    let buffer = "";
    const onData = (chunk) => {
      buffer += chunk.toString("utf8");
      const lines = buffer.split(/\r?\n/);
      // Multi-line SMTP responses have '-' after the 3-digit code; final line has ' '.
      for (let i = lines.length - 1; i >= 0; i -= 1) {
        const line = lines[i];
        if (/^\d{3} /.test(line)) {
          cleanup();
          const code = Number(line.slice(0, 3));
          if (code >= 400) return reject(new Error(`SMTP ${code}: ${buffer.trim()}`));
          return resolve({ code, text: buffer.trim() });
        }
      }
    };
    const onErr = (err) => {
      cleanup();
      reject(err);
    };
    const cleanup = () => {
      socket.off("data", onData);
      socket.off("error", onErr);
    };
    socket.on("data", onData);
    socket.once("error", onErr);
  });

const sendCommand = async (socket, cmd) => {
  socket.write(`${cmd}\r\n`);
  return readSmtpResponse(socket);
};

const sendOverSmtp = async ({ to, subject, text, html }) => {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT) || 587;
  const user = process.env.SMTP_USER || "";
  const pass = process.env.SMTP_PASS || "";
  const from = process.env.SMTP_FROM;
  const secure = process.env.SMTP_SECURE === "true" || port === 465;

  let socket = secure
    ? tls.connect({ host, port, servername: host })
    : net.connect({ host, port });

  socket.setTimeout(10000);
  await new Promise((resolve, reject) => {
    socket.once(secure ? "secureConnect" : "connect", resolve);
    socket.once("error", reject);
  });

  try {
    await readSmtpResponse(socket);
    await sendCommand(socket, `EHLO ${config.appName.toLowerCase().replace(/\s+/g, "-")}`);

    if (!secure && process.env.SMTP_STARTTLS !== "false") {
      try {
        await sendCommand(socket, "STARTTLS");
        socket = tls.connect({ socket, servername: host });
        await new Promise((resolve, reject) => {
          socket.once("secureConnect", resolve);
          socket.once("error", reject);
        });
        await sendCommand(socket, `EHLO ${config.appName.toLowerCase().replace(/\s+/g, "-")}`);
      } catch (_err) {
        // Continue plain if server didn't offer STARTTLS in local relays (e.g. MailHog).
      }
    }

    if (user && pass) {
      await sendCommand(socket, "AUTH LOGIN");
      await sendCommand(socket, Buffer.from(user).toString("base64"));
      await sendCommand(socket, Buffer.from(pass).toString("base64"));
    }

    await sendCommand(socket, `MAIL FROM:<${from}>`);
    await sendCommand(socket, `RCPT TO:<${to}>`);
    await sendCommand(socket, "DATA");

    const boundary = `b_${Date.now().toString(16)}`;
    const body = [
      `From: ${config.appName} <${from}>`,
      `To: ${to}`,
      `Subject: ${subject}`,
      "MIME-Version: 1.0",
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
      "",
      `--${boundary}`,
      "Content-Type: text/plain; charset=utf-8",
      "",
      text,
      "",
      `--${boundary}`,
      "Content-Type: text/html; charset=utf-8",
      "",
      html || text,
      "",
      `--${boundary}--`,
      ".",
    ].join("\r\n");

    socket.write(`${body}\r\n`);
    await readSmtpResponse(socket);
    await sendCommand(socket, "QUIT").catch(() => {});
  } finally {
    socket.end();
  }
};

const sendEmail = async ({ to, subject, text, html }) => {
  if (!isSmtpConfigured()) {
    console.log(`[email:dev] To: ${to} | Subject: ${subject}\n${text}`);
    return { delivered: false, mode: "log" };
  }
  await sendOverSmtp({ to, subject, text, html });
  return { delivered: true, mode: "smtp" };
};

module.exports = { sendEmail, isSmtpConfigured };
