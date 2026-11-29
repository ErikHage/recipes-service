const { createIntegrationDsl } = require('../../helpers/integration/dsl/integration-dsl');

describe('GET /recipes/:recipeId?scale (integration)', () => {
  const {
    github, recipeCache, recipes, cleanup,
  } = createIntegrationDsl();

  afterEach(cleanup);

  const hasPancakes = () => github.hasRecipe(
    'recipe: pancakes',
    'yield: 4',
    'ingredient: butter', 'amount: 2', 'unit: tablespoons',
    'ingredient: milk', 'amount: 4', 'unit: fluid ounces',
    'ingredient: sugar', 'amount: 3', 'unit: tablespoons',
    'ingredient: flour', 'amount: "0.33"', 'unit: cups',
    'ingredient: eggs', 'amount: 2', 'unit: large',
    'ingredient: salt', 'amount:', 'unit:',
  );

  it('scales the ingredients and the yield, moving to a larger unit where the amount is measurable', async () => {
    await hasPancakes();
    await recipeCache.refresh('expect: succeeds');

    await recipes.checkScaledRecipe(
      'recipe: pancakes',
      'scale: 2',
      'yield: 8',
      'ingredient: butter', 'amount: 0.25', 'unit: cups',
      'ingredient: milk', 'amount: 1', 'unit: cups',
      'ingredient: sugar', 'amount: 6', 'unit: tablespoons',
      'ingredient: flour', 'amount: 0.67', 'unit: cups',
      'ingredient: eggs', 'amount: 4', 'unit: large',
      'ingredient: salt', 'amount:', 'unit:',
    );
  });

  it('reads a third written as 0.33 as a third', async () => {
    await hasPancakes();
    await recipeCache.refresh('expect: succeeds');

    await recipes.checkScaledRecipe(
      'recipe: pancakes',
      'scale: 3',
      'yield: 12',
      'ingredient: butter', 'amount: 6', 'unit: tablespoons',
      'ingredient: milk', 'amount: 1.5', 'unit: cups',
      'ingredient: sugar', 'amount: 9', 'unit: tablespoons',
      'ingredient: flour', 'amount: 1', 'unit: cups',
      'ingredient: eggs', 'amount: 6', 'unit: large',
      'ingredient: salt', 'amount:', 'unit:',
    );
  });

  it('returns the recipe as saved at scale 1', async () => {
    await hasPancakes();
    await recipeCache.refresh('expect: succeeds');

    await recipes.checkRecipe('recipe: pancakes', 'scale: 1');
  });

  it('leaves the recipe as saved for the next request', async () => {
    await hasPancakes();
    await recipeCache.refresh('expect: succeeds');

    await recipes.checkScaledRecipe(
      'recipe: pancakes',
      'scale: 2',
      'yield: 8',
      'ingredient: butter', 'amount: 0.25', 'unit: cups',
      'ingredient: milk', 'amount: 1', 'unit: cups',
      'ingredient: sugar', 'amount: 6', 'unit: tablespoons',
      'ingredient: flour', 'amount: 0.67', 'unit: cups',
      'ingredient: eggs', 'amount: 4', 'unit: large',
      'ingredient: salt', 'amount:', 'unit:',
    );

    await recipes.checkRecipe('recipe: pancakes');
  });

  ['0', '4', '1.5', 'two', ''].forEach((scale) => {
    it(`rejects a scale of "${scale}"`, async () => {
      await github.hasRecipe('recipe: pancakes');
      await recipeCache.refresh('expect: succeeds');

      await recipes.checkScaleIsRejected('recipe: pancakes', `scale: ${scale}`);
    });
  });

  it('finds no recipe for an unknown id at any scale', async () => {
    await github.hasRecipe('recipe: pancakes');
    await recipeCache.refresh('expect: succeeds');

    await recipes.checkUnknownRecipeIsNotFound('scale: 2');
  });
});
