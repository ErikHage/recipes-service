const HealthController = require('./controllers/health');
const RecipesController = require('./controllers/recipes');
const RecipesService = require('./services/recipes');
const RecipeCache = require('./data/recipe-cache');
const SavedRecipes = require('./data/saved-recipes');
const RecipesDatasource = require('./services/recipes/datasource');
const RecipePrimer = require('./helpers/recipe-primer');
const { defaultSavedRecipesPath } = require('./helpers/constants');

const recipesDatasource = new RecipesDatasource();
const savedRecipes = new SavedRecipes(process.env.SAVED_RECIPES_PATH || defaultSavedRecipesPath);
const recipeCache = new RecipeCache(recipesDatasource, savedRecipes);
const recipesService = new RecipesService(recipeCache);
const recipesController = new RecipesController(recipesService);
const healthController = new HealthController();

const recipePrimer = new RecipePrimer(recipeCache);

module.exports = {
  recipesDatasource,
  recipePrimer,
  recipeCache,
  recipesService,
  recipesController,
  healthController,
};
