const { AppError } = require("../utils/app-error");

const notFoundHandler = (req, res, next) => {
  next(new AppError(`Route ${req.originalUrl} not found`, 404, "ROUTE_NOT_FOUND"));
};

const errorHandler = (error, req, res, next) => {
  const statusCode = error.statusCode || 500;
  const code = error.code || "INTERNAL_SERVER_ERROR";

  if (process.env.NODE_ENV !== "production") {
    console.error(error);
  }

  res.status(statusCode).json({
    success: false,
    message: error.message || "Something went wrong",
    error: {
      code,
      details: error.details || null,
    },
  });
};

module.exports = {
  notFoundHandler,
  errorHandler,
};
