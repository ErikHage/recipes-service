const { createAcceptanceDsl } = require('../../helpers/acceptance/dsl/acceptance-dsl');

describe('GET /recipes/:recipeId?scale (acceptance)', () => {
  const { recipes, cleanup } = createAcceptanceDsl();

  afterEach(cleanup);

  it('returns a recipe as saved at scale 1', async () => {
    await recipes.pickRecipe('recipe: any');

    await recipes.checkScaleOneReturnsRecipeAsSaved('recipe: any');
  });

  it('doubles a recipe\'s yield and ingredients at scale 2', async () => {
    await recipes.pickRecipe('recipe: any');

    await recipes.checkScaledRecipe('recipe: any', 'scale: 2');
  });

  it('scales every listed recipe at scale 3', async () => {
    await recipes.checkEveryListedRecipeScales('scale: 3');
  });

  ['0', '4', 'two'].forEach((scale) => {
    it(`rejects a scale of "${scale}"`, async () => {
      await recipes.pickRecipe('recipe: any');

      await recipes.checkScaleIsRejected('recipe: any', `scale: ${scale}`);
    });
  });
});
