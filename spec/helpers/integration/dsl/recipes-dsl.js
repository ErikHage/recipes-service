const { randomBytes } = require('crypto');
const { optional, parseDslArgs, required } = require('@feral-auth/ts-simple-dsl');

const { alias, ingredients, outcome } = require('./params');
const { FLAWS, aDraft } = require('../support/drafts');

/**
 * The recipes API, in words. Every step takes `"name: value"` strings, resolves
 * the names it is given through the world and hands the fixtures to the
 * driver, which does all the checking.
 */
const createRecipesDsl = (world, recipes) => ({
  /** `recipes` (comma-separated aliases): the list holds exactly these, in any order. */
  async checkListIsExactly(...args) {
    const params = parseDslArgs(args, { recipes: required().multiple({ separator: ',' }) });

    await recipes.listIsExactly(params.recipes.map((name) => world.recipeNamed(name)));
  },

  /**
   * `recipe`, optional `scale` (sent as the query parameter, as given).
   * Fetches it by id and checks it comes back as GitHub served it.
   */
  async checkRecipe(...args) {
    const params = parseDslArgs(args, { recipe: alias(), scale: optional() });

    await recipes.getReturnsRecipe(world.recipeNamed(params.recipe), params.scale);
  },

  /**
   * `recipe`, `scale`, `yield` (the scaled number of servings) and an
   * `ingredient` block for every ingredient in the recipe, giving the scaled
   * `amount` and `unit` it should come back with. Everything else in the
   * recipe should come back as GitHub served it.
   */
  async checkScaledRecipe(...args) {
    const params = parseDslArgs(args, {
      recipe: alias(),
      scale: required(),
      yield: required().asNumber(),
      ingredients: ingredients().atLeastOne(),
    });

    await recipes.getScaledReturnsRecipe(world.recipeNamed(params.recipe), params.scale, {
      servings: params.yield,
      ingredients: params.ingredients,
    });
  },

  /** `recipe`, optional `scale`, `reads`: the text the recipe's first step comes back with. */
  async checkFirstStep(...args) {
    const params = parseDslArgs(args, { recipe: alias(), scale: optional(), reads: required() });

    await recipes.getReturnsFirstStep(world.recipeNamed(params.recipe), params.scale, params.reads);
  },

  /** `recipe`, `scale` (sent as given). The request is rejected as invalid. */
  async checkScaleIsRejected(...args) {
    const params = parseDslArgs(args, { recipe: alias(), scale: required() });

    await recipes.getWithScaleIsRejectedAsBadRequest(world.recipeNamed(params.recipe), params.scale);
  },

  /**
   * Sends a draft recipe to be checked. `named` (its recipeName), optional
   * `reusing` (a recipe alias: the draft takes that file's recipeId),
   * optional `loaded from` (a recipe alias: the draft is sent as that file),
   * optional `flaw` (one way to break a rule; default: none), `expect: valid |
   * invalid`, and optional `problems`: each `<severity> <rule> <path>`,
   * comma-separated, which must be exactly the problems reported.
   */
  async checkDraft(...args) {
    const params = parseDslArgs(args, {
      named: required(),
      reusing: optional(),
      'loaded from': optional(),
      flaw: optional().allowedValues(...Object.keys(FLAWS)).withDefault('none'),
      expect: outcome('valid', 'invalid'),
      problems: optional().multiple({ separator: ',' }),
    });

    const draft = aDraft({
      named: params.named,
      flaw: params.flaw,
      ...(params.reusing === undefined ? {} : { recipeId: world.recipeNamed(params.reusing).content.recipeId }),
    });

    const loadedFrom = params['loaded from'];

    await recipes.validateReports(draft, {
      valid: params.expect === 'valid',
      problems: params.problems.map((problem) => problem.trim()),
    }, loadedFrom === undefined ? undefined : world.recipeNamed(loadedFrom).filename);
  },

  /** `body`: JSON text that is not an object, such as `[]`. It is rejected as a bad request. */
  async checkNonObjectDraftIsRejected(...args) {
    const params = parseDslArgs(args, { body: required() });

    await recipes.validateOfNonObjectIsRejectedAsBadRequest(params.body);
  },

  /** Optional `scale`, optional `id` (default: a random one). Asks for an id no recipe has; nothing comes back. */
  async checkUnknownRecipeIsNotFound(...args) {
    const params = parseDslArgs(args, { scale: optional(), id: optional() });
    const recipeId = params.id ?? `int-no-such-recipe-${randomBytes(3).toString('hex')}`;

    await recipes.getOfUnknownIdIsNotFound(recipeId, params.scale);
  },
});

module.exports = {
  createRecipesDsl,
};
