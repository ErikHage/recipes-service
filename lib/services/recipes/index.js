const logger = require('../../helpers/logging');
const errorFactory = require('../../error/error-factory');
const { scaleRecipe } = require('../../helpers/recipe-scaler');

class RecipesService {
  constructor(recipesCache) {
    this.recipesCache = recipesCache;
  }

  /** The recipe, its ingredients and yield multiplied by `scale`. The cached copy never changes. */
  async getRecipe(recipeId, scale = 1) {
    let recipe;

    try {
      recipe = this.recipesCache.getRecipe(recipeId);
    } catch (err) {
      logger.error('error getting recipe', err);
      throw err;
    }

    if (!recipe) {
      throw errorFactory.getErrorFromCode('RECIPE_NOT_FOUND', { recipeId });
    }

    return scaleRecipe(recipe, scale);
  }

  async getRecipes() {
    return this.recipesCache.getRecipesMetadata();
  }
}

module.exports = RecipesService;
