const { randomBytes } = require('crypto');
const { optional, parseDslArgs, required } = require('@feral-auth/ts-simple-dsl');

const { alias, named, scale } = require('./params');
const { FLAWS, aDraft } = require('../support/drafts');

/**
 * Recipes, in words. Every step takes `"name: value"` strings, resolves the
 * names it is given through the world and hands plain values to the driver,
 * which does all the checking. Steps return nothing: a picked recipe goes into
 * the world under its name, not back to the spec.
 */
const createRecipesDsl = (world, recipes) => ({
  /** `recipe` (the alias), optional `named` (a listed recipeName; default: the first listed). */
  async pickRecipe(...args) {
    const params = parseDslArgs(args, { recipe: alias(), named: named() });

    world.nameRecipe(params.recipe, await recipes.findListed(params.named));
  },

  /**
   * Every listed entry has a recipeId, filename, recipeName, filterMatchString, keywords,
   * ingredientNames and optionalIngredientNames.
   */
  async checkEveryListedRecipeIsSummarised(...args) {
    parseDslArgs(args, {});

    await recipes.listReturnsSummaries();
  },

  /** No recipeId appears twice in the list. */
  async checkListedIdsAreUnique(...args) {
    parseDslArgs(args, {});

    await recipes.listHasUniqueIds();
  },

  /** Every recipeId is a UUID, which an edit to the recipe does not change. */
  async checkListedIdsArePermanent(...args) {
    parseDslArgs(args, {});

    await recipes.listIdsAreUuids();
  },

  async checkSearchStringsAreLowercase(...args) {
    parseDslArgs(args, {});

    await recipes.listSearchStringsAreLowercase();
  },

  /** Optional `origin`: the Origin a browser would send. */
  async checkListAllowsAnyOrigin(...args) {
    const params = parseDslArgs(args, { origin: optional().withDefault('https://example.test') });

    await recipes.listAllowsAnyOrigin(params.origin);
  },

  /** `recipe`. Fetches it by id and checks it comes back in full. */
  async checkRecipe(...args) {
    const params = parseDslArgs(args, { recipe: alias() });

    await recipes.getReturnsFullRecipe(world.recipeNamed(params.recipe));
  },

  /** Fetches every listed recipe and checks each comes back in full. */
  async checkEveryListedRecipeComesBackInFull(...args) {
    parseDslArgs(args, {});

    await recipes.everyListedRecipeComesBackInFull();
  },

  /** Every listed filterMatchString is its recipe's own name and keywords, lowercased. */
  async checkSearchStringsMatchTheirRecipes(...args) {
    parseDslArgs(args, {});

    await recipes.listSearchStringsMatchRecipes();
  },

  /** Every listed entry has its recipe's own keywords, and each of its ingredient names once. */
  async checkKeywordsAndIngredientsMatchTheirRecipes(...args) {
    parseDslArgs(args, {});

    await recipes.listKeywordsAndIngredientsMatchRecipes();
  },

  /** `recipe`. At scale 1 it comes back exactly as it does with no scale. */
  async checkScaleOneReturnsRecipeAsSaved(...args) {
    const params = parseDslArgs(args, { recipe: alias() });

    await recipes.getAtScaleOneReturnsRecipeAsSaved(world.recipeNamed(params.recipe));
  },

  /** `recipe`, `scale: 2 | 3`. Its yield and quantities come back multiplied, and nothing else changes. */
  async checkScaledRecipe(...args) {
    const params = parseDslArgs(args, { recipe: alias(), scale: scale() });

    await recipes.getScaledReturnsScaledRecipe(world.recipeNamed(params.recipe), params.scale);
  },

  /** `scale: 2 | 3`. Every listed recipe comes back scaled, as checkScaledRecipe checks. */
  async checkEveryListedRecipeScales(...args) {
    const params = parseDslArgs(args, { scale: scale() });

    await recipes.everyListedRecipeScales(params.scale);
  },

  /** `recipe`, `scale` (sent as given). The request is rejected as invalid. */
  async checkScaleIsRejected(...args) {
    const params = parseDslArgs(args, { recipe: alias(), scale: required() });

    await recipes.getWithScaleIsRejectedAsBadRequest(world.recipeNamed(params.recipe), params.scale);
  },

  /** Asks for an id no recipe has; nothing comes back. */
  async checkUnknownRecipeIsNotFound(...args) {
    parseDslArgs(args, {});

    await recipes.getOfUnknownIdIsNotFound(`acc-no-such-recipe-${randomBytes(3).toString('hex')}`);
  },

  /**
   * Sends a draft recipe to be checked. Optional `named like` (a recipe alias:
   * the draft takes that listed recipe's name, so it would replace its file;
   * default: a name no recipe has), optional `flaw` (one way to break a rule;
   * default: none), `expect: valid | invalid`, and optional `problems`: each
   * `<severity> <rule> <path>`, comma-separated, which must be exactly the
   * problems reported.
   */
  async checkDraft(...args) {
    const params = parseDslArgs(args, {
      'named like': optional(),
      flaw: optional().allowedValues(...Object.keys(FLAWS)).withDefault('none'),
      expect: required().allowedValues('valid', 'invalid'),
      problems: optional().multiple({ separator: ',' }),
    });
    const like = params['named like'];

    await recipes.validateReports(aDraft({
      flaw: params.flaw,
      ...(like === undefined ? {} : { named: world.recipeNamed(like).recipeName }),
    }), {
      valid: params.expect === 'valid',
      problems: params.problems.map((problem) => problem.trim()),
    });
  },

  /** `body`: JSON text that is not an object, such as `[]`. It is rejected as a bad request. */
  async checkNonObjectDraftIsRejected(...args) {
    const params = parseDslArgs(args, { body: required() });

    await recipes.validateOfNonObjectIsRejectedAsBadRequest(params.body);
  },
});

module.exports = {
  createRecipesDsl,
};
