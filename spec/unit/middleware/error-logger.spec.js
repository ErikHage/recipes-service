const errorLogger = require('../../../lib/middleware/error-logger');
const logger = require('../../../lib/helpers/logging');

const META = { js: 'middleware/error-logger.js' };

describe('Error Logger Middleware', () => {
  const req = {};
  const res = {};
  let next;

  beforeEach(() => {
    next = sinon.stub();
    sinon.stub(logger, 'error');
    sinon.stub(logger, 'warn');
  });

  afterEach(() => {
    sinon.restore();
  });

  describe('when the error has toJSON', () => {
    it('should log the json and pass the error to next', () => {
      const err = new Error('some error');
      err.toJSON = () => '{"errors":[]}';

      errorLogger(err, req, res, next);

      expect(logger.error).to.have.been.calledWith('{"errors":[]}', META);
      expect(next).to.have.been.calledWith(err);
    });
  });

  describe('when the error does not have toJSON', () => {
    it('should log the string form and pass the error to next', () => {
      const err = new Error('some error');

      errorLogger(err, req, res, next);

      expect(logger.error).to.have.been.calledWith('Error: some error', META);
      expect(next).to.have.been.calledWith(err);
    });
  });

  describe('when the error is a client error', () => {
    it('should log a warning, not an error', () => {
      const err = new Error('not found');
      err.status = 404;

      errorLogger(err, req, res, next);

      expect(logger.warn).to.have.been.calledWith('Error: not found', META);
      expect(logger.error).to.not.have.been.called();
      expect(next).to.have.been.calledWith(err);
    });
  });

  describe('when the error is a server error', () => {
    it('should log an error', () => {
      const err = new Error('broken');
      err.status = 503;

      errorLogger(err, req, res, next);

      expect(logger.error).to.have.been.calledWith('Error: broken', META);
      expect(logger.warn).to.not.have.been.called();
    });
  });
});
