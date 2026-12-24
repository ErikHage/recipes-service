const request = require('supertest');

const { app, capturingServerLog } = require('./app');

/**
 * The single seam between the integration suite and the service's HTTP API.
 *
 * The integration counterpart of the acceptance suite's http client: the same
 * response record, but the app runs in-process through supertest instead of
 * over the network. This is the only module in the suite that issues a
 * request. It never throws on a non-2xx response and it never asserts.
 *
 * Response shape: { status, headers, body, rawBody, method, path, serverLog },
 * where `body` is parsed JSON or undefined when the body was empty or not JSON,
 * `headers` is a plain object with lowercase names, and `serverLog` is what the
 * app logged as a warning or an error while it handled the request.
 */

const BASE_PATH = '/api/recipes-service';

const parseBody = (rawBody) => {
  if (rawBody === '') {
    return undefined;
  }
  try {
    return JSON.parse(rawBody);
  } catch (err) {
    return undefined;
  }
};

const createHttpClient = () => {
  const send = async (method, path, body) => {
    const { result: res, serverLog } = await capturingServerLog(() => {
      const req = request(app)[method.toLowerCase()](`${BASE_PATH}${path}`)
        .set('accept', 'application/json');

      return body === undefined ? req : req.set('content-type', 'application/json').send(body);
    });
    const rawBody = res.text || '';

    return {
      status: res.status,
      headers: res.headers,
      body: parseBody(rawBody),
      rawBody,
      method,
      path,
      serverLog,
    };
  };

  return {
    get: (path) => send('GET', path),
    /** `body` is sent as JSON text: an object is serialized, a string is sent as it is. */
    post: (path, body) => send('POST', path, typeof body === 'string' ? body : JSON.stringify(body)),
  };
};

module.exports = {
  createHttpClient,
};
