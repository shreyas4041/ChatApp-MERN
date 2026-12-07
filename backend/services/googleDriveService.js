const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const config = require("../config");
const User = require("../models/User");

const isConfigured = () =>
  Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

const getRedirectUri = () =>
  process.env.GOOGLE_REDIRECT_URI ||
  `http://localhost:${config.port}/api/recordings/drive/callback`;

const signState = (userId) => {
  const payload = `${userId}:${Date.now()}`;
  const sig = crypto
    .createHmac("sha256", config.jwtSecret)
    .update(payload)
    .digest("hex");
  return Buffer.from(`${payload}:${sig}`).toString("base64url");
};

const verifyState = (state) => {
  try {
    const raw = Buffer.from(state, "base64url").toString("utf8");
    const [userId, ts, sig] = raw.split(":");
    if (!userId || !ts || !sig) return null;
    if (Date.now() - Number(ts) > 15 * 60 * 1000) return null;
    const expected = crypto
      .createHmac("sha256", config.jwtSecret)
      .update(`${userId}:${ts}`)
      .digest("hex");
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
    return userId;
  } catch {
    return null;
  }
};

const getAuthUrl = (userId, emailHint = "") => {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: getRedirectUri(),
    response_type: "code",
    access_type: "offline",
    prompt: "consent",
    scope: [
      "https://www.googleapis.com/auth/drive.file",
      "https://www.googleapis.com/auth/userinfo.email",
    ].join(" "),
    state: signState(String(userId)),
  });
  if (emailHint) params.set("login_hint", emailHint);
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
};

const exchangeCodeAndSave = async (code, state) => {
  const userId = verifyState(state);
  if (!userId) throw new Error("Invalid or expired OAuth state.");

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      redirect_uri: getRedirectUri(),
      grant_type: "authorization_code",
    }),
  });
  if (!tokenRes.ok) throw new Error("Could not exchange Google authorization code.");
  const tokens = await tokenRes.json();

  let driveEmail = "";
  const profileRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
  });
  if (profileRes.ok) {
    const profile = await profileRes.json();
    driveEmail = profile.email || "";
  }

  const update = {
    "googleDrive.connected": true,
    "googleDrive.email": driveEmail,
    "googleDrive.accessToken": tokens.access_token,
    "googleDrive.expiresAt": new Date(Date.now() + (tokens.expires_in || 3600) * 1000),
  };
  if (tokens.refresh_token) update["googleDrive.refreshToken"] = tokens.refresh_token;

  await User.updateOne({ _id: userId }, { $set: update });
  return { userId, email: driveEmail };
};

const ensureValidAccessToken = async (user) => {
  if (!user.googleDrive?.connected || !user.googleDrive?.accessToken) {
    throw new Error("Google Drive is not connected.");
  }
  const expiresAt = user.googleDrive.expiresAt ? new Date(user.googleDrive.expiresAt).getTime() : 0;
  if (expiresAt > Date.now() + 60 * 1000) {
    return user.googleDrive.accessToken;
  }
  if (!user.googleDrive.refreshToken) {
    throw new Error("Google Drive session expired. Please reconnect.");
  }

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      refresh_token: user.googleDrive.refreshToken,
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) throw new Error("Failed to refresh Google Drive token.");
  const data = await res.json();
  user.googleDrive.accessToken = data.access_token;
  user.googleDrive.expiresAt = new Date(Date.now() + (data.expires_in || 3600) * 1000);
  await user.save({ validateBeforeSave: false });
  return data.access_token;
};

const findOrCreateFolder = async (accessToken, folderName = "Vynora Recordings") => {
  const q = encodeURIComponent(
    `name='${folderName}' and mimeType='application/vnd.google-apps.folder' and trashed=false`,
  );
  const listRes = await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (listRes.ok) {
    const listData = await listRes.json();
    if (listData.files?.[0]?.id) return listData.files[0].id;
  }

  const createRes = await fetch("https://www.googleapis.com/drive/v3/files", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      name: folderName,
      mimeType: "application/vnd.google-apps.folder",
    }),
  });
  if (!createRes.ok) return null;
  const created = await createRes.json();
  return created.id;
};

const uploadRecordingToDrive = async (userId, recording) => {
  if (!isConfigured()) {
    throw new Error("Google Drive integration is not configured on the server.");
  }
  const user = await User.findById(userId).select(
    "+googleDrive.accessToken +googleDrive.refreshToken +googleDrive.expiresAt",
  );
  const accessToken = await ensureValidAccessToken(user);

  const absPath = path.resolve(
    __dirname,
    "../uploads",
    `.${recording.fileUrl.slice("/uploads".length)}`,
  );
  const fileBuffer = await fs.promises.readFile(absPath);
  const folderId = await findOrCreateFolder(accessToken);

  const boundary = `vynora_${Date.now().toString(16)}`;
  const metadata = {
    name: `${recording.title}.webm`,
    ...(folderId ? { parents: [folderId] } : {}),
  };

  const part1 = Buffer.from(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
      `--${boundary}\r\nContent-Type: ${recording.mimeType || "video/webm"}\r\n\r\n`,
    "utf8",
  );
  const part3 = Buffer.from(`\r\n--${boundary}--`, "utf8");
  const body = Buffer.concat([part1, fileBuffer, part3]);

  const uploadRes = await fetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": `multipart/related; boundary=${boundary}`,
      },
      body,
    },
  );

  if (!uploadRes.ok) {
    const errText = await uploadRes.text();
    throw new Error(`Google Drive upload failed: ${errText.slice(0, 200)}`);
  }
  return uploadRes.json();
};

module.exports = {
  isConfigured,
  getAuthUrl,
  exchangeCodeAndSave,
  uploadRecordingToDrive,
};
