const { createAcceptanceDsl } = require('../../helpers/acceptance/dsl/acceptance-dsl');

describe('POST /recipes/validate (acceptance)', () => {
  const { recipes, cleanup } = createAcceptanceDsl();

  afterEach(cleanup);

  it('finds no problems with a recipe that meets every rule', async () => {
    await recipes.checkDraft('expect: valid');
  });

  it('reports a broken rule as an error, with its path', async () => {
    await recipes.checkDraft(
      'flaw: steps numbered from 0',
      'expect: invalid',
      'problems: error steps steps[0].id',
    );
  });

  it('warns that a recipe replaces the listed recipe of the same name', async () => {
    await recipes.pickRecipe('recipe: any');

    await recipes.checkDraft(
      'named like: any',
      'expect: valid',
      'problems: warning file-name recipeName',
    );
  });

  it('rejects a body that is not an object', async () => {
    await recipes.checkNonObjectDraftIsRejected('body: []');
  });
});
