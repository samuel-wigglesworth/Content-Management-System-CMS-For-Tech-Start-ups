const logger = require("../config/logger");

// Central error handler - must be registered last in Express
function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  logger.error(err.message, { stack: err.stack, path: req.path });

  if (err.message === "Not allowed by CORS") {
    return res.status(403).json({ error: "Origin not allowed by CORS" });
  }

  if (err.name === "SequelizeValidationError") {
    return res.status(422).json({
      error: "Validation failed",
      details: err.errors.map((e) => ({ field: e.path, message: e.message })),
    });
  }

  if (err.name === "SequelizeUniqueConstraintError") {
    return res.status(409).json({ error: "A record with that value already exists" });
  }

  const status = err.status || err.statusCode || 500;
  res.status(status).json({
    error: status === 500 ? "Internal server error" : err.message,
  });
}

module.exports = errorHandler;
