const logger = require('../helpers/logging');

// a client error (4xx) is a warning, so it stays visible at LOG_LEVEL=warn
// without being reported as a fault in the service
const isClientError = (err) => Number.isInteger(err.status)
  && err.status >= 400 && err.status < 500;

module.exports = (err, req, res, next) => {
  const message = err.toJSON ? err.toJSON() : err.toString();
  const level = isClientError(err) ? 'warn' : 'error';

  logger[level](message, { js: 'middleware/error-logger.js' });
  next(err);
};
