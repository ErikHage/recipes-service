const { expectTrue } = require('./assertions');

/**
 * The app's recipe cache, refreshed from GitHub as the running service does on
 * startup and every 24 hours.
 */

const describeError = (error) => (error === undefined
  ? 'no error'
  : `${error.name}: ${error.message} (status ${error.status})`);

const createRecipeCacheDriver = (recipeCache) => ({
  /** Arranger: refreshes the cache and asserts it worked. */
  async refreshSucceeds() {
    const { error } = await recipeCache.refresh();

    expectTrue(
      error === undefined,
      `refreshing the recipe cache\n  expected: success\n  actual:   ${describeError(error)}`,
    );
  },

  /** The refresh works, and logs an error that names the one file it left out, `recipe`'s. */
  async refreshLeavesOut(recipe) {
    const { error, serverLog } = await recipeCache.refresh();

    expectTrue(
      error === undefined
        && serverLog.length === 1
        && serverLog[0].startsWith(`error: Left out ${recipe.filename}: `),
      `refreshing the recipe cache\n  expected: success, logging only that it left out ${recipe.filename}\n  actual:   ${describeError(error)}\n  server log: ${serverLog.join('\n    ') || 'nothing'}`,
    );
  },

  /** The service starts again, and has recipes, or none, before it asks GitHub. */
  async restartFinds(hasRecipes) {
    const actual = await recipeCache.restart();

    expectTrue(
      actual === hasRecipes,
      `restarting the service\n  expected: ${hasRecipes ? 'a' : 'no'} saved copy of the recipes\n  actual:   ${actual ? 'a' : 'no'} saved copy`,
    );
  },

  /** The refresh rejects, passing on the status GitHub replied with. */
  async refreshIsRejectedWithStatus(status) {
    const { error } = await recipeCache.refresh();

    expectTrue(
      error !== undefined && error.status === status,
      `refreshing the recipe cache\n  expected: rejected with status ${status}\n  actual:   ${describeError(error)}`,
    );
  },
});

module.exports = {
  createRecipeCacheDriver,
};
