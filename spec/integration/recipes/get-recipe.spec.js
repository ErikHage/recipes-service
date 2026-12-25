const { createIntegrationDsl } = require('../../helpers/integration/dsl/integration-dsl');

describe('GET /recipes/:recipeId (integration)', () => {
  const {
    github, recipeCache, recipes, cleanup,
  } = createIntegrationDsl();

  afterEach(cleanup);

  it('returns the full recipe', async () => {
    await github.hasRecipe('recipe: pancakes', 'keywords: breakfast, sweet');
    await recipeCache.refresh('expect: succeeds');

    await recipes.checkRecipe('recipe: pancakes');
  });

  it('returns the source of a recipe that has one', async () => {
    await github.hasRecipe('recipe: pancakes', 'source: Good Eats', 'source url: https://example.com/pancakes');
    await github.hasRecipe('recipe: tomato-soup', 'source: Grandma');
    await recipeCache.refresh('expect: succeeds');

    await recipes.checkRecipe('recipe: pancakes');
    await recipes.checkRecipe('recipe: pancakes', 'scale: 1');
    await recipes.checkRecipe('recipe: tomato-soup');
  });

  it('returns an empty nutrition object when the recipe has none', async () => {
    await github.hasRecipe('recipe: tomato-soup', 'nutrition: none');
    await recipeCache.refresh('expect: succeeds');

    await recipes.checkRecipe('recipe: tomato-soup');
  });

  it('fills in an empty serving size when the recipe\'s nutrition has none', async () => {
    await github.hasRecipe('recipe: tomato-soup', 'nutrition: no-serving-size');
    await recipeCache.refresh('expect: succeeds');

    await recipes.checkRecipe('recipe: tomato-soup');
  });

  it('finds no recipe for an unknown id', async () => {
    await github.hasRecipe('recipe: pancakes');
    await recipeCache.refresh('expect: succeeds');

    await recipes.checkUnknownRecipeIsNotFound();
  });

  // Every JavaScript object has these names, the recipe cache included
  ['constructor', 'toString', '__proto__'].forEach((id) => {
    it(`finds no recipe for the id "${id}"`, async () => {
      await recipes.checkUnknownRecipeIsNotFound(`id: ${id}`);
    });
  });
});
