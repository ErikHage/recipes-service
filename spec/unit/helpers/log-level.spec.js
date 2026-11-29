const { DEFAULT_LEVEL, resolveLogLevel } = require('../../../lib/helpers/log-level');

describe('Log Level', () => {
  describe('when LOG_LEVEL is not set', () => {
    it('should default to debug', () => {
      expect(DEFAULT_LEVEL).to.equal('debug');
      expect(resolveLogLevel(undefined)).to.equal('debug');
    });
  });

  describe('when LOG_LEVEL is blank', () => {
    it('should default to debug', () => {
      expect(resolveLogLevel('  ')).to.equal('debug');
    });
  });

  describe('when LOG_LEVEL is a winston level', () => {
    it('should use it', () => {
      expect(resolveLogLevel('warn')).to.equal('warn');
    });

    it('should ignore case and surrounding spaces', () => {
      expect(resolveLogLevel(' WARN ')).to.equal('warn');
    });
  });

  describe('when LOG_LEVEL is not a winston level', () => {
    it('should throw an error that names the valid levels', () => {
      expect(() => resolveLogLevel('warning'))
        .to.throw('LOG_LEVEL "warning" is not valid. Use one of: error, warn, info, verbose, debug, silly');
    });

    it('should not accept an inherited property name', () => {
      expect(() => resolveLogLevel('constructor')).to.throw('is not valid');
    });
  });
});
