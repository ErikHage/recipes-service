const joi = require('joi');

const tryDecorator = require('../middleware/try-decorator');
const validator = require('../helpers/validator');
const serializer = require('../serializers/recipes');

const { statusCodes } = require('../helpers/constants');

const getRecipeQuerySchema = joi.object({
  scale: joi.number().integer().valid(1, 2, 3).default(1),
});

class RecipesController {
  constructor(recipesService) {
    this.recipesService = recipesService;

    this.getRecipes = tryDecorator(this.getRecipesRaw.bind(this));
    this.getRecipe = tryDecorator(this.getRecipeRaw.bind(this));
  }

  async getRecipesRaw(req, res) {
    const recipes = await this.recipesService.getRecipes();
    const responseBody = serializer.getRecipes.toResponse(recipes);

    res.status(statusCodes.OK).send(responseBody);
  }

  async getRecipeRaw(req, res) {
    const { recipeId } = req.params;
    const { scale } = validator.validate(req.query || {}, getRecipeQuerySchema);

    const recipe = await this.recipesService.getRecipe(recipeId, scale);
    const responseBody = serializer.getRecipe.toResponse(recipe);

    res.status(statusCodes.OK).send(responseBody);
  }
}

module.exports = RecipesController;
