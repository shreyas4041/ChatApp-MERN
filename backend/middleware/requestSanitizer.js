const DANGEROUS_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const NO_TRIM_FIELDS = new Set(["password", "content"]);

const sanitizeValue = (value, key = "") => {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item, key));
  }

  if (value && typeof value === "object") {
    return Object.entries(value).reduce((acc, [entryKey, entryValue]) => {
      if (
        DANGEROUS_KEYS.has(entryKey) ||
        entryKey.startsWith("$") ||
        entryKey.includes(".")
      ) {
        return acc;
      }

      acc[entryKey] = sanitizeValue(entryValue, entryKey);
      return acc;
    }, {});
  }

  if (typeof value === "string") {
    const withoutNullBytes = value.replace(/\0/g, "");
    return NO_TRIM_FIELDS.has(key) ? withoutNullBytes : withoutNullBytes.trim();
  }

  return value;
};

const sanitizeRequest = (req, _res, next) => {
  if (req.body && typeof req.body === "object") {
    req.body = sanitizeValue(req.body);
  }

  if (req.query && typeof req.query === "object") {
    req.query = sanitizeValue(req.query);
  }

  if (req.params && typeof req.params === "object") {
    req.params = sanitizeValue(req.params);
  }

  next();
};

module.exports = {
  sanitizeRequest,
};
