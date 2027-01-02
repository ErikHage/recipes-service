const { optional, parseDslArgs, required } = require('@feral-auth/ts-simple-dsl');

const { alias, ingredientsWithNotes } = require('./params');
const { aRecipe, anEditOf } = require('../support/github-mock');

/** What each flaw makes of the id in the file; `null` leaves it out. */
const ID_FLAWS = { 'no id': null, 'malformed id': 'not-a-uuid' };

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
   * servings; default 4) and `ingredient` blocks (see params.ingredientsWithNotes;
   * default: 2 cups of flour and 2 whole eggs), and `step` (the text of the
   * first step).
   * The file gets an id of its own, unless `reusing` (a recipe alias: that
   * file's id) or `flaw: no id | malformed id` is given.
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
      reusing: optional(),
      flaw: optional().allowedValues(...Object.keys(ID_FLAWS)),
      ingredients: ingredientsWithNotes(),
    });

    world.nameRecipe(params.recipe, github.serves(aRecipe({
      alias: params.recipe,
      ...(params.named === undefined ? {} : { named: params.named }),
      keywords: params.keywords,
      nutrition: params.nutrition,
      ...(params.reusing === undefined ? {} : { recipeId: world.recipeNamed(params.reusing).content.recipeId }),
      ...(params.flaw === undefined ? {} : { recipeId: ID_FLAWS[params.flaw] }),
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

  /** `recipe`, `keywords` (comma-separated): the file changes to have these, so its sha does too. */
  async editRecipe(...args) {
    const params = parseDslArgs(args, { recipe: alias(), keywords: required().multiple({ separator: ',' }) });
    const recipe = world.recipeNamed(params.recipe);

    world.replaceRecipe(params.recipe, github.servesEdited(
      recipe,
      anEditOf(recipe, { keywords: params.keywords }),
    ));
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
