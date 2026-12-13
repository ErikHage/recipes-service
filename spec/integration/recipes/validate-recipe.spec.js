const { createIntegrationDsl } = require('../../helpers/integration/dsl/integration-dsl');

describe('POST /recipes/validate (integration)', () => {
  const {
    github, recipeCache, recipes, cleanup,
  } = createIntegrationDsl();

  afterEach(cleanup);

  it('finds no problems with a recipe that meets every rule', async () => {
    await recipes.checkDraft('named: Crispy Oven Fries', 'expect: valid');
  });

  it('reports a broken rule as an error, with its path', async () => {
    await recipes.checkDraft(
      'named: Crispy Oven Fries',
      'flaw: steps numbered from 0',
      'expect: invalid',
      'problems: error steps steps[0].id',
    );
  });

  it('reports a quantity written as text, as in the older recipes', async () => {
    await recipes.checkDraft(
      'named: Crispy Oven Fries',
      'flaw: quantity as text',
      'expect: invalid',
      'problems: error ingredients.quantity.value ingredients[0].quantity.value',
    );
  });

  it('still calls a recipe with only warnings valid', async () => {
    await recipes.checkDraft(
      'named: Crispy Oven Fries',
      'flaw: singular yield',
      'expect: valid',
      'problems: warning yield yield.kind',
    );
  });

  it('reports an id that another recipe already uses', async () => {
    await github.hasRecipe('recipe: pancakes');
    await recipeCache.refresh('expect: succeeds');

    await recipes.checkDraft(
      'named: Crispy Oven Fries',
      'reusing: pancakes',
      'expect: invalid',
      'problems: error recipeId recipeId',
    );
  });

  it('warns that a recipe replaces the file of the same name, and accepts that file\'s id', async () => {
    await github.hasRecipe('recipe: pancakes');
    await recipeCache.refresh('expect: succeeds');

    await recipes.checkDraft(
      'named: Pancakes',
      'reusing: pancakes',
      'expect: valid',
      'problems: warning file-name recipeName',
    );
  });

  ['[]', '"text"', '7'].forEach((body) => {
    it(`rejects a body of ${body}`, async () => {
      await recipes.checkNonObjectDraftIsRejected(`body: ${body}`);
    });
  });
});
