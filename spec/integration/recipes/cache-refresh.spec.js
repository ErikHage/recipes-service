const { createIntegrationDsl } = require('../../helpers/integration/dsl/integration-dsl');

describe('Recipe cache refresh from GitHub (integration)', () => {
  const {
    github, recipeCache, recipes, cleanup,
  } = createIntegrationDsl();

  afterEach(cleanup);

  it('fetches the listing and every recipe file', async () => {
    await github.hasRecipe('recipe: pancakes');
    await github.hasRecipe('recipe: tomato-soup');

    await recipeCache.refresh('expect: succeeds');

    await github.checkEveryFileWasFetched();
    await recipes.checkRecipe('recipe: pancakes');
    await recipes.checkRecipe('recipe: tomato-soup');
  });

  it('keeps the id of a recipe that was edited, and lists it once', async () => {
    await github.hasRecipe('recipe: pancakes', 'keywords: breakfast');
    await recipeCache.refresh('expect: succeeds');
    await github.editRecipe('recipe: pancakes', 'keywords: breakfast, sweet');

    await recipeCache.refresh('expect: succeeds');

    await recipes.checkRecipe('recipe: pancakes');
    await recipes.checkListIsExactly('recipes: pancakes');
  });

  ['no id', 'malformed id'].forEach((flaw) => {
    it(`leaves out a file with ${flaw}, and logs it`, async () => {
      await github.hasRecipe('recipe: pancakes', `flaw: ${flaw}`);
      await github.hasRecipe('recipe: tomato-soup');

      await recipeCache.refresh('expect: succeeds', 'leaving out: pancakes');

      await recipes.checkListIsExactly('recipes: tomato-soup');
    });
  });

  it('gives an id that two files have to the first, and logs the other', async () => {
    await github.hasRecipe('recipe: pancakes');
    await github.hasRecipe('recipe: waffles', 'reusing: pancakes');

    await recipeCache.refresh('expect: succeeds', 'leaving out: waffles');

    await recipes.checkRecipe('recipe: pancakes');
    await recipes.checkListIsExactly('recipes: pancakes');
  });

  it('fails when GitHub returns an error', async () => {
    await github.failsToList('status: 500');

    await recipeCache.refresh('expect: is rejected');
  });

  it('keeps the recipes it has when GitHub returns an error', async () => {
    await github.hasRecipe('recipe: pancakes');
    await recipeCache.refresh('expect: succeeds');
    await github.failsToList('status: 500');

    await recipeCache.refresh('expect: is rejected');

    await recipes.checkRecipe('recipe: pancakes');
    await recipes.checkListIsExactly('recipes: pancakes');
  });

  it('serves the recipes it saved when it starts again without GitHub', async () => {
    await github.hasRecipe('recipe: pancakes', 'keywords: breakfast');
    await github.hasRecipe('recipe: tomato-soup');
    await recipeCache.refresh('expect: succeeds');

    await recipeCache.restartWithoutGithub('finding: saved recipes');

    await recipes.checkRecipe('recipe: pancakes');
    await recipes.checkListIsExactly('recipes: pancakes, tomato-soup');
  });

  it('keeps its saved recipes when a refresh fails', async () => {
    await github.hasRecipe('recipe: pancakes');
    await recipeCache.refresh('expect: succeeds');
    await github.failsToList('status: 500');
    await recipeCache.refresh('expect: is rejected');

    await recipeCache.restartWithoutGithub('finding: saved recipes');

    await recipes.checkListIsExactly('recipes: pancakes');
  });

  it('has nothing to serve when it never loaded any', async () => {
    await recipeCache.restartWithoutGithub('finding: nothing saved');
  });
});
