const { query } = require("../config/db");
const { verifyToken } = require("../utils/jwt");
const { AppError } = require("../utils/app-error");

const requireAuth = async (req, res, next) => {
  try {
    const authorization = req.headers.authorization || "";

    if (!authorization.startsWith("Bearer ")) {
      throw new AppError("Authorization token is required", 401, "UNAUTHORIZED");
    }

    const token = authorization.split(" ")[1];
    const payload = verifyToken(token);
    const users = await query("SELECT * FROM users WHERE id = ? LIMIT 1", [payload.userId]);

    if (!users.length) {
      throw new AppError("User not found", 401, "UNAUTHORIZED");
    }

    req.user = users[0];
    req.auth = payload;

    next();
  } catch (error) {
    if (error.name === "JsonWebTokenError" || error.name === "TokenExpiredError") {
      return next(new AppError("Invalid or expired token", 401, "UNAUTHORIZED"));
    }

    return next(error);
  }
};

module.exports = {
  requireAuth,
};
