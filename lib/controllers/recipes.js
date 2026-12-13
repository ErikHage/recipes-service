const joi = require('joi');

const tryDecorator = require('../middleware/try-decorator');
const validator = require('../helpers/validator');
const serializer = require('../serializers/recipes');

const { statusCodes } = require('../helpers/constants');

const getRecipeQuerySchema = joi.object({
  scale: joi.number().integer().valid(1, 2, 3).default(1),
});

/** Only the shape: the recipe standards check the rest, and report it as problems. */
const validateRecipeBodySchema = joi.object().unknown(true).required();

/** The file the recipe was loaded from, when it was: a file name, never a path. */
const validateRecipeQuerySchema = joi.object({
  filename: joi.string().pattern(/^[^/\\]+\.json$/),
});

class RecipesController {
  constructor(recipesService) {
    this.recipesService = recipesService;

    this.getRecipes = tryDecorator(this.getRecipesRaw.bind(this));
    this.getRecipe = tryDecorator(this.getRecipeRaw.bind(this));
    this.validateRecipe = tryDecorator(this.validateRecipeRaw.bind(this));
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

  /** 200 with the problems for any JSON object, valid or not. 400 only when the body is not one. */
  async validateRecipeRaw(req, res) {
    validator.validate(req.body, validateRecipeBodySchema);
    const { filename } = validator.validate(req.query || {}, validateRecipeQuerySchema);

    const problems = await this.recipesService.validateRecipe(req.body, filename);
    const responseBody = serializer.validateRecipe.toResponse(problems);

    res.status(statusCodes.OK).send(responseBody);
  }
}

module.exports = RecipesController;
