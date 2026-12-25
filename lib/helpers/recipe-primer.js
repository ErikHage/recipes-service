const logger = require('./logging');

const refreshTimeout = 24 * 60 * 60 * 1000;
/** After a refresh that failed. One refresh is about 150 calls, and GitHub allows 5,000 an hour. */
const retryTimeout = 10 * 60 * 1000;

class RecipePrimer {
  constructor(recipesCache) {
    this.recipesCache = recipesCache;
  }

  async prime(exitOnFail = false) {
    logger.info('Priming recipe cache');

    let nextTimeout = refreshTimeout;

    try {
      await this.recipesCache.refreshCache();
      logger.info('Recipe cache primed');
    } catch (err) {
      logger.error('Error priming recipe cache');
      logger.error(err);
      if (exitOnFail) {
        process.exit(69);
      }
      nextTimeout = retryTimeout;
    }

    setTimeout(() => {
      this.prime();
    }, nextTimeout);
  }
}

module.exports = RecipePrimer;
