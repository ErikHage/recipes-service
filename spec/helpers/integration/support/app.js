/**
 * The in-process service, and the one module in the suite that requires lib/.
 *
 * Specs, DSL modules and drivers never require lib/; they reach the app through
 * the http client and through this module's refresh and reset. Only support/
 * and init.js may load the code under test, because something has to start it
 * and put it in a known state.
 *
 * init.js sets the environment the app needs before this file is first loaded.
 */
const { rmSync } = require('fs');
const path = require('path');

const app = require('../../../../lib/app');
const dependencies = require('../../../../lib/dependencies');
const logger = require('../../../../lib/helpers/logging');

/**
 * Runs `send` and resolves to `{ result, serverLog }`, where `serverLog` is what
 * the app logged meanwhile as a warning or an error, each as `<level>: <text>`.
 * init.js silences the logger, so the log is captured here: a passing 404 test
 * stays quiet and a failing one can show it.
 */
const CAPTURED_LEVELS = ['warn', 'error'];

const capturingServerLog = async (send) => {
  const serverLog = [];
  const originals = {};

  CAPTURED_LEVELS.forEach((level) => {
    originals[level] = logger[level];
    logger[level] = (...args) => serverLog.push(`${level}: ${args.map((arg) => (
      typeof arg === 'string' ? arg : JSON.stringify(arg))).join(' ')}`);
  });

  try {
    return { result: await send(), serverLog };
  } finally {
    CAPTURED_LEVELS.forEach((level) => {
      logger[level] = originals[level];
    });
  }
};

/**
 * The app's recipe cache, refreshed the way the running service refreshes it,
 * but never throwing: like the http client, it reports what happened and
 * leaves the verdict to the drivers.
 *
 * `beforeRefresh` runs first. The test context uses it to install the GitHub
 * mocks, so the listing they serve holds every recipe the spec has declared.
 */
const createRecipeCacheClient = ({ beforeRefresh = () => {} } = {}) => ({
  /** Resolves to `{ error, serverLog }`, where `error` is undefined when the refresh succeeded. */
  async refresh() {
    beforeRefresh();

    const { result: error, serverLog } = await capturingServerLog(
      () => dependencies.recipeCache.refreshCache().then(() => undefined, (err) => err),
    );

    return { error, serverLog };
  },

  /**
   * What a new process does before it asks GitHub: starts with an empty cache,
   * and loads the saved copy. Resolves to whether that had any recipes.
   */
  async restart() {
    dependencies.recipeCache.cache = {};

    return dependencies.recipeCache.loadSavedCopy();
  },

  /**
   * Empties the cache, and deletes its saved copy. Without this, a test that never refreshes would still
   * see the last test's recipes. There is no
   * public way to clear it, so this reaches into the field.
   */
  reset() {
    dependencies.recipeCache.cache = {};
    rmSync(path.dirname(process.env.SAVED_RECIPES_PATH), { recursive: true, force: true });
  },
});

module.exports = {
  app,
  capturingServerLog,
  createRecipeCacheClient,
};
