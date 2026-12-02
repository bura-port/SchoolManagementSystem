function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal server error.';

  if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
    statusCode = 409;
    message = 'A record with that unique value already exists.';
  } else if (err.code === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
    statusCode = 400;
    message = 'Referenced record does not exist.';
  } else if (err.code && String(err.code).startsWith('SQLITE_CONSTRAINT')) {
    statusCode = 400;
    message = 'Invalid data constraint.';
  }

  if (statusCode >= 500) {
    console.error(err);
    message = 'Internal server error.';
  }

  return res.status(statusCode).json({ error: message });
}

module.exports = errorHandler;