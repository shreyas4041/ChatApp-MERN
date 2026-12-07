// Mobile numbers are stored normalized: digits with an optional leading "+".
// Users should include the country code (e.g. +919876543210) so a number is
// unique worldwide.
const normalizePhone = (raw) => {
  if (typeof raw !== "string") return null;
  let value = raw.trim().replace(/[\s().-]/g, "");
  if (value.startsWith("00")) value = `+${value.slice(2)}`;
  return /^\+?\d{7,15}$/.test(value) ? value : null;
};

module.exports = { normalizePhone };
