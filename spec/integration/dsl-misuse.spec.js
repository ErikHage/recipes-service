const { createIntegrationDsl } = require('../helpers/integration/dsl/integration-dsl');

describe('the integration DSL', () => {
  const {
    github, recipeCache, recipes, misuse, cleanup,
  } = createIntegrationDsl();

  afterEach(cleanup);

  it('rejects a misspelled parameter before calling the app', async () => {
    await misuse.expectStepRejected(
      () => recipes.checkRecipe('recipee: pancakes'),
      "unknown parameter: 'recipee'",
      'missing required parameter: recipe',
    );
  });

  it('rejects a step that takes no parameters when given one', async () => {
    await misuse.expectStepRejected(
      () => github.checkEveryFileWasFetched('recipe: pancakes'),
      "unknown parameter: 'recipe'",
    );
  });

  it('rejects an amount that is neither a number nor quoted', async () => {
    await misuse.expectStepRejected(
      () => github.hasRecipe('recipe: pancakes', 'ingredient: salt', 'amount: a pinch', 'unit:'),
      'quote it to give a string',
    );
  });

  it('rejects an outcome it does not know', async () => {
    await misuse.expectStepRejected(
      () => recipeCache.refresh('expect: works'),
      "'works'",
    );
  });
});
