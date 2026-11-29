const { npm: LEVELS } = require('winston').config;

const DEFAULT_LEVEL = 'debug';

// a typo in LOG_LEVEL must stop the service, not silence its logs
const resolveLogLevel = (value) => {
  const level = (value || '').trim().toLowerCase();

  if (level === '') {
    return DEFAULT_LEVEL;
  }

  if (!Object.prototype.hasOwnProperty.call(LEVELS.levels, level)) {
    throw new Error(`LOG_LEVEL "${value}" is not valid. Use one of: ${Object.keys(LEVELS.levels).join(', ')}`);
  }

  return level;
};

module.exports = {
  DEFAULT_LEVEL,
  resolveLogLevel,
};
