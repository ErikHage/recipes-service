const { createIntegrationDsl } = require('../../helpers/integration/dsl/integration-dsl');

describe('GET /recipes (integration)', () => {
  const {
    github, recipeCache, recipes, cleanup,
  } = createIntegrationDsl();

  afterEach(cleanup);

  it('lists a summary of every recipe GitHub serves', async () => {
    await github.hasRecipe('recipe: pancakes', 'keywords: breakfast, sweet');
    await github.hasRecipe('recipe: tomato-soup');
    await recipeCache.refresh('expect: succeeds');

    await recipes.checkListIsExactly('recipes: pancakes, tomato-soup');
  });

  it('lists which ingredients are optional', async () => {
    await github.hasRecipe(
      'recipe: brownies',
      'ingredient: Cocoa', 'amount: 1', 'unit: cups',
      'ingredient: Walnuts', 'amount: 0.5', 'unit: cups', 'notes: chopped, optional',
    );
    await recipeCache.refresh('expect: succeeds');

    await recipes.checkListIsExactly('recipes: brownies');
  });

  it('lists the keywords and ingredient names a recipe has after an edit', async () => {
    await github.hasRecipe(
      'recipe: garlic-bread',
      'keywords: bread',
      'ingredient: Garlic', 'amount: 2', 'unit: cloves',
      'ingredient: Unsalted Butter', 'amount: 4', 'unit: tablespoons',
    );
    await recipeCache.refresh('expect: succeeds');
    await github.editRecipe('recipe: garlic-bread', 'keywords: bread, side');
    await recipeCache.refresh('expect: succeeds');

    await recipes.checkListIsExactly('recipes: garlic-bread');
  });
});
