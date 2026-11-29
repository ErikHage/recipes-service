require('./chai');
const sinon = require('sinon');

// must be set before lib/ is loaded; dotenv will not override it with the real token
process.env.GITHUB_API_TOKEN = 'test-token';

// the app logger writes to the console and to ./logs. Silence it for tests
const logger = require('../../lib/helpers/logging');

Object.values(logger.transports).forEach((transport) => {
  // eslint-disable-next-line no-param-reassign
  transport.silent = true;
});

global.sinon = sinon;
