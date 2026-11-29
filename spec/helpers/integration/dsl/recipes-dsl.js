const { randomBytes } = require('crypto');
const { optional, parseDslArgs, required } = require('@feral-auth/ts-simple-dsl');

const { alias, ingredients } = require('./params');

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

  /** `recipe`, `scale` (sent as given). The request is rejected as invalid. */
  async checkScaleIsRejected(...args) {
    const params = parseDslArgs(args, { recipe: alias(), scale: required() });

    await recipes.getWithScaleIsRejectedAsBadRequest(world.recipeNamed(params.recipe), params.scale);
  },

  /** Optional `scale`. Asks for an id no recipe has; nothing comes back. */
  async checkUnknownRecipeIsNotFound(...args) {
    const params = parseDslArgs(args, { scale: optional() });

    await recipes.getOfUnknownIdIsNotFound(`int-no-such-recipe-${randomBytes(3).toString('hex')}`, params.scale);
  },
});

module.exports = {
  createRecipesDsl,
};
