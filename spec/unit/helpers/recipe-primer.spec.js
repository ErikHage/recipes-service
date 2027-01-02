const RecipePrimer = require('../../../lib/helpers/recipe-primer');
const logger = require('../../../lib/helpers/logging');

const SOMETHING_WENT_WRONG = new Error('Something went wrong');
const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const TEN_MINUTES_MS = 10 * 60 * 1000;

describe('Recipe Primer', () => {
  let primerInstance;
  let recipeCacheStub;
  let clock;

  beforeEach(() => {
    clock = sinon.useFakeTimers();
    recipeCacheStub = {
      refreshCache: sinon.stub(),
      loadSavedCopy: sinon.stub(),
    };
    sinon.stub(logger, 'info');
    sinon.stub(logger, 'error');
    sinon.stub(process, 'exit');

    primerInstance = new RecipePrimer(recipeCacheStub);
  });

  afterEach(() => {
    clock.restore();
    sinon.restore();
  });

  describe('#start', () => {
    it('should load the saved copy before it asks GitHub', async () => {
      recipeCacheStub.loadSavedCopy.resolves(true);
      recipeCacheStub.refreshCache.resolves();

      await primerInstance.start();

      expect(recipeCacheStub.loadSavedCopy).to.have.been.calledBefore(recipeCacheStub.refreshCache);
      expect(recipeCacheStub.refreshCache).to.have.been.calledOnce();
    });

    it('should keep running on the saved copy when GitHub fails, and try again in 10 minutes', async () => {
      recipeCacheStub.loadSavedCopy.resolves(true);
      recipeCacheStub.refreshCache.rejects(SOMETHING_WENT_WRONG);

      await primerInstance.start();
      await clock.tickAsync(TEN_MINUTES_MS);

      expect(process.exit).to.not.have.been.called();
      expect(recipeCacheStub.refreshCache).to.have.been.calledTwice();
    });

    it('should exit with code 69 when GitHub fails and there is no saved copy', async () => {
      recipeCacheStub.loadSavedCopy.resolves(false);
      recipeCacheStub.refreshCache.rejects(SOMETHING_WENT_WRONG);

      await primerInstance.start();

      expect(process.exit).to.have.been.calledWith(69);
    });
  });

  describe('#prime', () => {
    describe('when the refresh succeeds', () => {
      it('should refresh the cache and log that it was primed', async () => {
        recipeCacheStub.refreshCache.resolves();

        await primerInstance.prime();

        expect(recipeCacheStub.refreshCache).to.have.been.calledOnce();
        expect(logger.info).to.have.been.calledWith('Recipe cache primed');
        expect(logger.error).to.not.have.been.called();
      });

      it('should prime again after 24 hours', async () => {
        recipeCacheStub.refreshCache.resolves();

        await primerInstance.prime();
        clock.tick(ONE_DAY_MS - 1);
        expect(recipeCacheStub.refreshCache).to.have.been.calledOnce();

        clock.tick(1);
        expect(recipeCacheStub.refreshCache).to.have.been.calledTwice();
      });
    });

    describe('when the refresh fails and exitOnFail is false', () => {
      it('should log the error without exiting or logging that it was primed', async () => {
        recipeCacheStub.refreshCache.rejects(SOMETHING_WENT_WRONG);

        await primerInstance.prime();

        expect(logger.error).to.have.been.calledWith('Error priming recipe cache');
        expect(logger.error).to.have.been.calledWith(SOMETHING_WENT_WRONG);
        expect(logger.info).to.not.have.been.calledWith('Recipe cache primed');
        expect(process.exit).to.not.have.been.called();
      });

      it('should try again every 10 minutes until a refresh succeeds, then after 24 hours', async () => {
        recipeCacheStub.refreshCache.rejects(SOMETHING_WENT_WRONG);
        recipeCacheStub.refreshCache.onThirdCall().resolves();

        await primerInstance.prime();
        await clock.tickAsync(TEN_MINUTES_MS - 1);
        expect(recipeCacheStub.refreshCache).to.have.been.calledOnce();

        await clock.tickAsync(1);
        expect(recipeCacheStub.refreshCache).to.have.been.calledTwice();

        await clock.tickAsync(TEN_MINUTES_MS);
        expect(recipeCacheStub.refreshCache).to.have.been.calledThrice();

        await clock.tickAsync(ONE_DAY_MS - 1);
        expect(recipeCacheStub.refreshCache).to.have.been.calledThrice();

        await clock.tickAsync(1);
        expect(recipeCacheStub.refreshCache.callCount).to.equal(4);
      });
    });

    describe('when the refresh fails and exitOnFail is true', () => {
      it('should exit the process with code 69', async () => {
        recipeCacheStub.refreshCache.rejects(SOMETHING_WENT_WRONG);

        await primerInstance.prime(true);

        expect(process.exit).to.have.been.calledWith(69);
        expect(logger.info).to.not.have.been.calledWith('Recipe cache primed');
      });
    });
  });
});
