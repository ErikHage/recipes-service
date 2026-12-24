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

  it('reports a source without a name', async () => {
    await recipes.checkDraft(
      'named: Crispy Oven Fries',
      'flaw: source without a name',
      'expect: invalid',
      'problems: error source source.name',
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

  it('reports a step marker that is not an amount', async () => {
    await recipes.checkDraft(
      'named: Crispy Oven Fries',
      'flaw: step amount that is not one',
      'expect: invalid',
      'problems: error steps steps[0].text',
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

  it('accepts the id of the file a recipe was loaded from, when its name gives another file', async () => {
    await github.hasRecipe('recipe: apple-sauce', 'named: Applesauce');
    await recipeCache.refresh('expect: succeeds');

    await recipes.checkDraft(
      'named: Applesauce',
      'reusing: apple-sauce',
      'loaded from: apple-sauce',
      'expect: valid',
      'problems: warning file-name recipeName, warning file-name recipeName',
    );
  });

  it('reports that id when the recipe is not sent as that file', async () => {
    await github.hasRecipe('recipe: apple-sauce', 'named: Applesauce');
    await recipeCache.refresh('expect: succeeds');

    await recipes.checkDraft(
      'named: Applesauce',
      'reusing: apple-sauce',
      'expect: invalid',
      'problems: error recipeId recipeId',
    );
  });

  ['[]', '"text"', '7'].forEach((body) => {
    it(`rejects a body of ${body}`, async () => {
      await recipes.checkNonObjectDraftIsRejected(`body: ${body}`);
    });
  });
});
