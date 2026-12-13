const router = require('express').Router();
const dependencies = require('./dependencies');

router.get(
  '/health',
  dependencies.healthController.getHealth,
);

router.get(
  '/recipes',
  dependencies.recipesController.getRecipes,
);

router.post(
  '/recipes/validate',
  dependencies.recipesController.validateRecipe,
);

router.get(
  '/recipes/:recipeId',
  dependencies.recipesController.getRecipe,
);

module.exports = router;
