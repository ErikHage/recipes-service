const getRecipes = {
  toResponse: (recipes) => recipes.map(entry => ({
    recipeId: entry.recipeId,
    filename: entry.filename,
    recipeName: entry.name,
    filterMatchString: entry.filterMatchString,
    keywords: entry.keywords,
    ingredientNames: entry.ingredientNames,
    optionalIngredientNames: entry.optionalIngredientNames,
  })),
};

const toIngredientResponse = (ingredient) => ({
  quantity: {
    kind: ingredient.quantity.kind,
    value: ingredient.quantity.value,
  },
  name: ingredient.name,
  notes: ingredient.notes,
});

const toStepResponse = (step) => ({
  id: step.id,
  text: step.text,
});

const toSourceResponse = (source) => ({
  name: source.name,
  ...(source.url ? { url: source.url } : {}),
});

const toNutritionResponse = (nutrition) => ({
  servingSize: {
    type: nutrition.servingSize?.type ?? '',
    value: nutrition.servingSize?.value ?? null,
  },
  calories: nutrition.calories,
  fats: nutrition.fats,
  carbohydrates: nutrition.carbohydrates,
  sugars: nutrition.sugars,
  protein: nutrition.protein,
});

const getRecipe = {
  toResponse: (recipe) => ({
    recipeId: recipe.recipeId,
    recipeName: recipe.recipeName,
    // Left out, not empty, when the recipe has none
    ...(recipe.source ? { source: toSourceResponse(recipe.source) } : {}),
    prep: {
      kind: recipe.prep.kind,
      value: recipe.prep.value,
    },
    cook: {
      kind: recipe.cook.kind,
      value: recipe.cook.value,
    },
    yield: {
      kind: recipe.yield.kind,
      value: recipe.yield.value,
    },
    ingredients: recipe.ingredients.map(toIngredientResponse),
    steps: recipe.steps.map(toStepResponse),
    keywords: recipe.keywords,
    nutrition: recipe.nutrition ? toNutritionResponse(recipe.nutrition) : {},
  }),
};

const validateRecipe = {
  toResponse: (problems) => ({
    valid: problems.every(problem => problem.severity !== 'error'),
    problems: problems.map(problem => ({
      path: problem.path,
      rule: problem.rule,
      message: problem.message,
      severity: problem.severity,
    })),
  }),
};

module.exports = {
  getRecipes,
  getRecipe,
  validateRecipe,
};
