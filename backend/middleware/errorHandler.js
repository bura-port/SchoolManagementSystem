
function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  let statusCode = err.statusCode || err.status || 500;
  let message = err.message || 'Internal server error.';

  // MySQL duplicate entry (unique constraint)
  if (err.code === 'ER_DUP_ENTRY') {
    statusCode = 409;
    message = 'A record with that unique value already exists.';
  }

  // MySQL foreign key constraint violation
  else if (err.code === 'ER_NO_REFERENCED_ROW_2') {
    statusCode = 400;
    message = 'Referenced record does not exist.';
  }

  // MySQL foreign key constraint prevents deletion or update
  else if (err.code === 'ER_ROW_IS_REFERENCED_2') {
    statusCode = 400;
    message = 'This record is referenced by another record.';
  }

  // Other MySQL constraint violations
  else if (
    err.code === 'ER_CHECK_CONSTRAINT_VIOLATED' ||
    err.code === 'ER_BAD_NULL_ERROR' ||
    err.code === 'ER_NO_DEFAULT_FOR_FIELD'
  ) {
    statusCode = 400;
    message = 'Invalid data constraint.';
  }

  // Body parser problems (bad JSON, body too large)
  if (err.type === 'entity.parse.failed') {
    message = 'The request could not be read.';
  }

  if (statusCode >= 500) {
    console.error(err);
    message = 'Internal server error.';
  }

  return res.status(statusCode).json({ error: message });
}

module.exports = errorHandler;
