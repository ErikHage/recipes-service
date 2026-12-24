const { optional, parseDslArgs, required } = require('@feral-auth/ts-simple-dsl');

const { alias, ingredients } = require('./params');
const { aRecipe } = require('../support/github-mock');

/**
 * The GitHub repo the app loads from, in words. These steps arrange the world
 * a spec runs in; nothing reaches the app until the cache is refreshed.
 */
const createGithubDsl = (world, github) => ({
  /**
   * `recipe` (the alias, also the filename: `tomato-soup` -> tomato-soup.json),
   * optional `named` (the recipeName inside the file; default: the alias,
   * title-cased), `keywords` (comma-separated),
   * `source` (who or what it is from) and `source url`,
   * `nutrition: some | no-serving-size | none`, `yield` (the number of
   * servings; default 4) and `ingredient` blocks (see params.ingredients;
   * default: 2 cups of flour and 2 whole eggs), and `step` (the text of the
   * first step).
   */
  async hasRecipe(...args) {
    const params = parseDslArgs(args, {
      recipe: alias(),
      named: optional(),
      keywords: optional().multiple({ separator: ',' }),
      source: optional(),
      'source url': optional(),
      nutrition: optional().allowedValues('some', 'no-serving-size', 'none').withDefault('some'),
      yield: optional().asNumber(),
      step: optional(),
      ingredients: ingredients(),
    });

    world.nameRecipe(params.recipe, github.serves(aRecipe({
      alias: params.recipe,
      ...(params.named === undefined ? {} : { named: params.named }),
      keywords: params.keywords,
      nutrition: params.nutrition,
      ...(params.source === undefined ? {} : {
        source: {
          name: params.source,
          ...(params['source url'] === undefined ? {} : { url: params['source url'] }),
        },
      }),
      ...(params.yield === undefined ? {} : { servings: params.yield }),
      ...(params.step === undefined ? {} : { step: params.step }),
      ...(params.ingredients.length === 0 ? {} : { ingredients: params.ingredients }),
    })));
  },

  /** `status`: what GitHub replies when the app lists the repo. */
  async failsToList(...args) {
    const params = parseDslArgs(args, { status: required().asInteger() });

    world.nameListingFailure(params.status);
    github.listingFailsWith(params.status);
  },

  /** The last refresh fetched the listing and every recipe file it named. */
  async checkEveryFileWasFetched(...args) {
    parseDslArgs(args, {});

    github.everyServedFileWasFetched();
  },
});

module.exports = {
  createGithubDsl,
};
