// "#Team Updates!" -> "team-updates". Keeps letters of any language.
const normalizeChannelName = (raw) =>
  typeof raw === "string"
    ? raw
        .trim()
        .toLowerCase()
        .replace(/^#+/, "")
        .replace(/\s+/g, "-")
        .replace(/[^\p{L}\p{M}\p{N}_-]/gu, "")
        .replace(/-{2,}/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 50)
    : "";

module.exports = { normalizeChannelName };
