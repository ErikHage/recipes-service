const winston = require('winston');

const { resolveLogLevel } = require('./log-level');

// this module is the first in lib/ to need the environment, so .env is loaded here
require('dotenv').config();

const level = resolveLogLevel(process.env.LOG_LEVEL);

const LOG_LEVEL_PADDING = (new Array(6)).join(' ');
const FILE_NAME_PADDING = (new Array(60)).join(' ');

const pad = (val, str, padLeft) => {
  if (typeof str === 'undefined') {
    return val;
  } else if (padLeft) {
    return (val + str).slice(-val.length);
  }
  return (str + val).substring(0, val.length);
};

const logFormatter = (options) => `${options.timestamp()} - ${pad(LOG_LEVEL_PADDING, options.level.toUpperCase(), true)}[${((options.meta && options.meta.js) ? pad(FILE_NAME_PADDING, options.meta.js, true) : pad(FILE_NAME_PADDING, '', true))}] - ${(options.message ? options.message : '')}`;

const baseOptions = () => ({
  level,
  json: false,
  timestamp: () => new Date().toISOString(),
  formatter: logFormatter,
  handleExceptions: true,
});

module.exports = new (winston.Logger)({
  transports: [
    new (winston.transports.Console)(baseOptions()),
    new (winston.transports.File)({
      ...baseOptions(),
      maxsize: 10000000,
      maxFiles: 10,
      dirname: './logs',
      filename: 'rwb.log',
      eol: '\n',
    }),
  ],
});
