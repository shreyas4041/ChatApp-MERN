const mongoose = require("mongoose");

const isValidObjectId = (value) =>
  (typeof value === "string" || value instanceof mongoose.Types.ObjectId) &&
  mongoose.Types.ObjectId.isValid(value) &&
  String(new mongoose.Types.ObjectId(value)) === String(value);

const isNonEmptyString = (value) =>
  typeof value === "string" && value.trim().length > 0;

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Express middleware: validates one or more route params as ObjectIds.
const validateObjectIdParams =
  (...names) =>
    (req, res, next) => {
      for (const name of names) {
        if (!isValidObjectId(req.params[name])) {
          return res.status(400).json({ message: `Invalid ${name}` });
        }
      }
      next();
    };

class HttpError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
    this.publicMessage = message;
  }
}

module.exports = {
  isValidObjectId,
  isNonEmptyString,
  escapeRegex,
  validateObjectIdParams,
  HttpError,
};
