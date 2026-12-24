const RecipesService = require('../../../lib/services/recipes');
const logger = require('../../../lib/helpers/logging');

const SOMETHING_WENT_WRONG = new Error('Something went wrong');
const ERROR_WAS_EXPECTED = new Error('An error was expected but was not thrown');

describe('Recipes Service', () => {
  let serviceInstance;
  let recipesCacheStub;

  const recipeId = 'some-recipe-id';
  const recipe = { sha: recipeId, recipeName: 'some-recipe-name' };

  beforeEach(() => {
    recipesCacheStub = {
      getRecipe: sinon.stub(),
      getRecipesMetadata: sinon.stub(),
      getRecipeFiles: sinon.stub(),
    };
    sinon.stub(logger, 'error');

    serviceInstance = new RecipesService(recipesCacheStub);
  });

  afterEach(() => {
    sinon.restore();
  });

  describe('#validateRecipe', () => {
    it('should check the recipe against the recipes in the cache', async () => {
      const uuid = '3f2b8c1e-9d4a-4b6e-8f1a-2c3d4e5f6a7b';
      recipesCacheStub.getRecipeFiles.returns([{ filename: 'some-recipe.json', recipeId: uuid }]);

      const problems = await serviceInstance.validateRecipe({ recipeId: uuid, recipeName: 'Other Recipe' });

      expect(problems).to.deep.include({
        path: 'recipeId',
        rule: 'recipeId',
        message: 'The recipe in some-recipe.json uses this id. '
          + 'To edit that recipe, load some-recipe.json. Otherwise, use a new UUID.',
        severity: 'error',
      });
      expect(recipesCacheStub.getRecipeFiles).to.have.been.called();
    });

    it('should take the recipe as the file it was loaded from', async () => {
      const uuid = '3f2b8c1e-9d4a-4b6e-8f1a-2c3d4e5f6a7b';
      recipesCacheStub.getRecipeFiles.returns([{ filename: 'some-recipe.json', recipeId: uuid }]);

      const problems = await serviceInstance.validateRecipe(
        { recipeId: uuid, recipeName: 'Other Recipe' },
        'some-recipe.json',
      );

      expect(problems.map(problem => problem.path)).to.not.include('recipeId');
    });
  });

  describe('#getRecipes', () => {
    it('should return the metadata from the cache', async () => {
      const metadata = [{ sha: recipeId }];
      recipesCacheStub.getRecipesMetadata.returns(metadata);

      const result = await serviceInstance.getRecipes();

      expect(result).to.equal(metadata);
    });
  });

  describe('#getRecipe', () => {
    describe('when the recipe is cached', () => {
      it('should return the recipe', async () => {
        const cached = { ...recipe, steps: [{ id: 1, text: 'Add {{0.5 cups}} milk.' }] };
        recipesCacheStub.getRecipe.returns(cached);

        const result = await serviceInstance.getRecipe(recipeId);

        expect(result).to.deep.equal({ ...cached, steps: [{ id: 1, text: 'Add 1/2 cup milk.' }] });
        expect(recipesCacheStub.getRecipe).to.have.been.calledWith(recipeId);
      });
    });

    describe('when a scale is given', () => {
      const cachedRecipe = () => ({
        sha: recipeId,
        recipeName: 'some-recipe-name',
        yield: { kind: 'servings', value: 4 },
        ingredients: [{ quantity: { kind: 'tablespoons', value: 2 }, name: 'butter' }],
        steps: [{ id: 1, text: 'Melt the {{2 tablespoons}} butter.' }],
      });

      it('should return the recipe scaled', async () => {
        recipesCacheStub.getRecipe.returns(cachedRecipe());

        const result = await serviceInstance.getRecipe(recipeId, 2);

        expect(result.yield).to.deep.equal({ kind: 'servings', value: 8 });
        expect(result.ingredients[0].quantity).to.deep.equal({ kind: 'cups', value: 0.25 });
        expect(result.steps[0].text).to.equal('Melt the 1/4 cup butter.');
      });

      it('should leave the cached recipe as it was', async () => {
        const cached = cachedRecipe();
        recipesCacheStub.getRecipe.returns(cached);

        await serviceInstance.getRecipe(recipeId, 3);

        expect(cached).to.deep.equal(cachedRecipe());
      });
    });

    describe('when the recipe is not cached', () => {
      it('should throw a RECIPE_NOT_FOUND error', async () => {
        recipesCacheStub.getRecipe.returns(undefined);

        try {
          await serviceInstance.getRecipe(recipeId);
        } catch (err) {
          expect(err.code).to.equal('RECIPE_NOT_FOUND');
          expect(err.status).to.equal(404);
          expect(err.stack).to.include(recipeId);
          return;
        }
        throw ERROR_WAS_EXPECTED;
      });
    });

    describe('when the cache throws', () => {
      it('should log and rethrow the error', async () => {
        recipesCacheStub.getRecipe.throws(SOMETHING_WENT_WRONG);

        try {
          await serviceInstance.getRecipe(recipeId);
        } catch (err) {
          expect(err).to.equal(SOMETHING_WENT_WRONG);
          expect(logger.error).to.have.been.calledWith('error getting recipe', SOMETHING_WENT_WRONG);
          return;
        }
        throw ERROR_WAS_EXPECTED;
      });
    });
  });
});
