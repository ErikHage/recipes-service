const { createIntegrationDsl } = require('../../helpers/integration/dsl/integration-dsl');

describe('GET /recipes/:recipeId, amounts in steps (integration)', () => {
  const {
    github, recipeCache, recipes, cleanup,
  } = createIntegrationDsl();

  afterEach(cleanup);

  const hasPancakes = async () => {
    await github.hasRecipe('recipe: pancakes', 'step: Whisk {{2 tablespoons}} butter into {{1.5 cups}} milk, 1 tablespoon at a time.');
    await recipeCache.refresh('expect: succeeds');
  };

  it('writes the amounts out when no scale is given', async () => {
    await hasPancakes();

    await recipes.checkFirstStep(
      'recipe: pancakes',
      'reads: Whisk 2 tablespoons butter into 1 1/2 cups milk, 1 tablespoon at a time.',
    );
  });

  it('scales the marked amounts only, moving to a larger unit as the ingredients do', async () => {
    await hasPancakes();

    await recipes.checkFirstStep(
      'recipe: pancakes',
      'scale: 2',
      'reads: Whisk 1/4 cup butter into 3 cups milk, 1 tablespoon at a time.',
    );
  });

  it('shows no braces for a marker that was not closed', async () => {
    await github.hasRecipe('recipe: pancakes', 'step: Whisk {{2 tablespoons butter into the milk.');
    await recipeCache.refresh('expect: succeeds');

    await recipes.checkFirstStep(
      'recipe: pancakes',
      'reads: Whisk 2 tablespoons butter into the milk.',
    );
  });

  it('leaves the amounts as saved for the next request', async () => {
    await hasPancakes();

    await recipes.checkFirstStep(
      'recipe: pancakes',
      'scale: 3',
      'reads: Whisk 6 tablespoons butter into 4 1/2 cups milk, 1 tablespoon at a time.',
    );
    await recipes.checkFirstStep(
      'recipe: pancakes',
      'scale: 1',
      'reads: Whisk 2 tablespoons butter into 1 1/2 cups milk, 1 tablespoon at a time.',
    );
  });
});
