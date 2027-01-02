const RecipeCache = require('../../../lib/data/recipe-cache');
const logger = require('../../../lib/helpers/logging');

const SOMETHING_WENT_WRONG = new Error('Something went wrong');
const ERROR_WAS_EXPECTED = new Error('An error was expected but was not thrown');

describe('Recipe Cache', () => {
  let cacheInstance;
  let datasourceStub;
  let savedRecipesStub;

  const buildMetadata = (i) => ({
    name: `Recipe ${i}`,
    filename: `recipe-${i}.json`,
  });
  /** A different v4 UUID for each `i` from 0 to 99. */
  const buildId = (i) => `3f2b8c1e-9d4a-4b6e-8f1a-2c3d4e5f6a${String(i).padStart(2, '0')}`;

  /** What GitHub serves: `[metadata, recipe]` pairs, in the order it lists them. */
  const serve = (...files) => {
    datasourceStub.getRecipes.resolves(files.map(([metadata]) => metadata));
    files.forEach(([{ filename }, recipe]) => {
      datasourceStub.getRecipe.withArgs(filename).resolves(recipe);
    });
  };

  const pancakesMetadata = { name: 'Pancakes', filename: 'pancakes.json' };
  const pancakesId = buildId(99);
  const pancakes = { recipeId: pancakesId, recipeName: 'Fluffy Pancakes', keywords: ['Breakfast', 'sweet'] };

  beforeEach(() => {
    datasourceStub = {
      getRecipes: sinon.stub(),
      getRecipe: sinon.stub(),
    };
    savedRecipesStub = { save: sinon.stub().resolves(), load: sinon.stub().resolves([]) };
    sinon.stub(logger, 'info');
    sinon.stub(logger, 'error');

    cacheInstance = new RecipeCache(datasourceStub, savedRecipesStub);
  });

  afterEach(() => {
    sinon.restore();
  });

  describe('#refreshCache', () => {
    describe('when there are no recipes', () => {
      it('should leave the cache empty', async () => {
        datasourceStub.getRecipes.resolves([]);

        await cacheInstance.refreshCache();

        expect(cacheInstance.cache).to.deep.equal({});
        expect(datasourceStub.getRecipe).to.not.have.been.called();
      });
    });

    describe('when there are recipes', () => {
      it('should fetch and cache each recipe by the id in its file', async () => {
        serve([pancakesMetadata, pancakes]);

        await cacheInstance.refreshCache();

        expect(cacheInstance.cache).to.deep.equal({
          [pancakesId]: {
            ...pancakesMetadata,
            ...pancakes,
            filterMatchString: 'fluffy.pancakes.breakfast.sweet',
          },
        });
      });
    });

    it('should save the files as GitHub served them', async () => {
      serve([pancakesMetadata, pancakes]);

      await cacheInstance.refreshCache();

      expect(savedRecipesStub.save).to.have.been.calledOnceWithExactly(
        [{ metadata: pancakesMetadata, recipe: pancakes }],
      );
    });

    describe('when there are more than 10 recipes', () => {
      it('should cache all of them and log progress every 10', async () => {
        serve(...[...Array(12).keys()].map((i) => (
          [buildMetadata(i), { recipeId: buildId(i), recipeName: 'Some Recipe' }])));

        await cacheInstance.refreshCache();

        expect(Object.keys(cacheInstance.cache)).to.have.length(12);
        expect(logger.info).to.have.been.calledWith('fetched 10 recipes');
        expect(logger.info).to.have.been.calledWith('fetched 12 recipes');
      });
    });

    [undefined, null, '', 7, 'not-a-uuid', pancakesId.toUpperCase()].forEach((recipeId) => {
      describe(`when a file's recipeId is ${JSON.stringify(recipeId)}`, () => {
        it('should leave the file out, log it, and cache the rest', async () => {
          serve([buildMetadata(0), { recipeId, recipeName: 'Recipe Zero' }], [pancakesMetadata, pancakes]);

          await cacheInstance.refreshCache();

          expect(Object.keys(cacheInstance.cache)).to.deep.equal([pancakesId]);
          expect(logger.error).to.have.been.calledOnceWithExactly(
            'Left out recipe-0.json: its recipeId is not a lowercase version 4 UUID',
          );
        });
      });
    });

    describe('when two files have the same recipeId', () => {
      it('should keep the first listed and log the other', async () => {
        serve([pancakesMetadata, pancakes], [buildMetadata(0), { ...pancakes, recipeName: 'Copied Pancakes' }]);

        await cacheInstance.refreshCache();

        expect(cacheInstance.getRecipe(pancakesId).recipeName).to.equal('Fluffy Pancakes');
        expect(cacheInstance.getRecipesMetadata()).to.have.length(1);
        expect(logger.error).to.have.been.calledOnceWithExactly(
          `Left out recipe-0.json: pancakes.json has the same recipeId, ${pancakesId}`,
        );
      });
    });

    describe('when the recipes changed since the last refresh', () => {
      beforeEach(async () => {
        serve([pancakesMetadata, pancakes]);
        await cacheInstance.refreshCache();
      });

      it('should replace a recipe that was edited', async () => {
        serve([pancakesMetadata, { recipeId: pancakesId, recipeName: 'Thin Pancakes' }]);

        await cacheInstance.refreshCache();

        expect(cacheInstance.getRecipe(pancakesId).recipeName).to.equal('Thin Pancakes');
        expect(cacheInstance.getRecipe(pancakesId).keywords).to.be.undefined();
      });

      it('should keep the id of a recipe whose file was renamed', async () => {
        serve([{ name: 'Crepes', filename: 'crepes.json' }, pancakes]);

        await cacheInstance.refreshCache();

        expect(cacheInstance.getRecipeFiles()).to.deep.equal([{ filename: 'crepes.json', recipeId: pancakesId }]);
        expect(logger.error).to.not.have.been.called();
      });

      it('should drop a recipe whose file was deleted', async () => {
        serve([buildMetadata(0), { recipeId: buildId(0), recipeName: 'Recipe Zero' }]);

        await cacheInstance.refreshCache();

        expect(cacheInstance.getRecipe(pancakesId)).to.be.undefined();
      });
    });

    describe('when fetching the recipe list fails', () => {
      it('should log and rethrow the error', async () => {
        datasourceStub.getRecipes.rejects(SOMETHING_WENT_WRONG);

        try {
          await cacheInstance.refreshCache();
        } catch (err) {
          expect(err).to.equal(SOMETHING_WENT_WRONG);
          expect(logger.error).to.have.been.calledWith('Error refreshing cache');
          expect(logger.error).to.have.been.calledWith(SOMETHING_WENT_WRONG);
          expect(cacheInstance.cache).to.deep.equal({});
          expect(savedRecipesStub.save).to.not.have.been.called();
          return;
        }
        throw ERROR_WAS_EXPECTED;
      });
    });

    describe('when fetching a recipe fails partway through', () => {
      it('should rethrow and keep the recipes of the last refresh', async () => {
        serve([pancakesMetadata, pancakes]);
        await cacheInstance.refreshCache();
        serve([buildMetadata(0), { recipeId: buildId(0), recipeName: 'Recipe Zero' }], [buildMetadata(1)]);
        datasourceStub.getRecipe.withArgs('recipe-1.json').rejects(SOMETHING_WENT_WRONG);

        try {
          await cacheInstance.refreshCache();
        } catch (err) {
          expect(err).to.equal(SOMETHING_WENT_WRONG);
          expect(Object.keys(cacheInstance.cache)).to.deep.equal([pancakesId]);
          expect(savedRecipesStub.save).to.have.been.calledOnce();
          return;
        }
        throw ERROR_WAS_EXPECTED;
      });
    });
  });

  describe('#loadSavedCopy', () => {
    it('should cache the saved recipes, as a refresh would, and say there are some', async () => {
      savedRecipesStub.load.resolves([{ metadata: pancakesMetadata, recipe: pancakes }]);

      expect(await cacheInstance.loadSavedCopy()).to.be.true();

      expect(cacheInstance.cache).to.deep.equal({
        [pancakesId]: {
          ...pancakesMetadata,
          ...pancakes,
          filterMatchString: 'fluffy.pancakes.breakfast.sweet',
        },
      });
      expect(datasourceStub.getRecipes).to.not.have.been.called();
    });

    it('should say there are none when nothing is saved', async () => {
      expect(await cacheInstance.loadSavedCopy()).to.be.false();
      expect(cacheInstance.cache).to.deep.equal({});
    });
  });

  describe('filterMatchString', () => {
    [
      ['the name and keywords', { keywords: ['Breakfast', 'sweet'] }, 'fluffy.pancakes.breakfast.sweet'],
      ['the name only, with no keywords', { keywords: undefined }, 'fluffy.pancakes'],
      ['the name only, with an empty keywords list', { keywords: [] }, 'fluffy.pancakes'],
    ].forEach(([what, change, expected]) => {
      it(`should be ${what}`, async () => {
        serve([pancakesMetadata, { ...pancakes, ...change }]);

        await cacheInstance.refreshCache();

        expect(cacheInstance.getRecipe(pancakesId).filterMatchString).to.equal(expected);
      });
    });
  });

  describe('#getRecipesMetadata', () => {
    it('should return only the metadata fields of each cached recipe', async () => {
      serve([pancakesMetadata, { ...pancakes, ingredients: [{ name: 'Milk' }, { name: 'Eggs' }] }]);
      await cacheInstance.refreshCache();

      expect(cacheInstance.getRecipesMetadata()).to.deep.equal([{
        recipeId: pancakesId,
        filename: 'pancakes.json',
        name: 'Pancakes',
        filterMatchString: 'fluffy.pancakes.breakfast.sweet',
        keywords: ['Breakfast', 'sweet'],
        ingredientNames: ['Milk', 'Eggs'],
        optionalIngredientNames: [],
      }]);
    });

    it('should name an ingredient once when the recipe lists it twice', async () => {
      const ingredients = [{ name: 'Water', notes: 'cold' }, { name: 'Eggs' }, { name: 'Water', notes: 'hot' }];
      serve([pancakesMetadata, { ...pancakes, ingredients }]);
      await cacheInstance.refreshCache();

      expect(cacheInstance.getRecipesMetadata()[0].ingredientNames).to.deep.equal(['Water', 'Eggs']);
    });

    ['optional', 'diced, optional', 'divided (optional)', 'Optional'].forEach((notes) => {
      it(`should call an ingredient optional when its notes are "${notes}"`, async () => {
        const ingredients = [{ name: 'Eggs', notes: 'beaten' }, { name: 'Nuts', notes }, { name: 'Milk' }];
        serve([pancakesMetadata, { ...pancakes, ingredients }]);
        await cacheInstance.refreshCache();

        const [{ ingredientNames, optionalIngredientNames }] = cacheInstance.getRecipesMetadata();
        expect(ingredientNames).to.deep.equal(['Eggs', 'Nuts', 'Milk']);
        expect(optionalIngredientNames).to.deep.equal(['Nuts']);
      });
    });

    it('should not call an ingredient optional when another line needs it', async () => {
      const ingredients = [
        { name: 'Sugar', notes: 'optional' }, { name: 'Nuts', notes: 'optional' },
        { name: 'Sugar', notes: '' }, { name: 'Nuts', notes: 'chopped, optional' },
      ];
      serve([pancakesMetadata, { ...pancakes, ingredients }]);
      await cacheInstance.refreshCache();

      expect(cacheInstance.getRecipesMetadata()[0].optionalIngredientNames).to.deep.equal(['Nuts']);
    });

    it('should give empty lists for a recipe with no keywords or ingredients', async () => {
      serve([pancakesMetadata, { ...pancakes, keywords: undefined }]);
      await cacheInstance.refreshCache();

      const [summary] = cacheInstance.getRecipesMetadata();
      const { keywords, ingredientNames, optionalIngredientNames } = summary;
      expect(keywords).to.deep.equal([]);
      expect(ingredientNames).to.deep.equal([]);
      expect(optionalIngredientNames).to.deep.equal([]);
    });

    it('should return an empty array when nothing is cached', () => {
      expect(cacheInstance.getRecipesMetadata()).to.deep.equal([]);
    });
  });

  describe('#getRecipeFiles', () => {
    it('should return the file name and the id in the file of each cached recipe', async () => {
      serve([pancakesMetadata, pancakes]);
      await cacheInstance.refreshCache();

      expect(cacheInstance.getRecipeFiles()).to.deep.equal([{
        filename: 'pancakes.json',
        recipeId: pancakesId,
      }]);
    });

    it('should return an empty array when nothing is cached', () => {
      expect(cacheInstance.getRecipeFiles()).to.deep.equal([]);
    });
  });

  describe('#getRecipe', () => {
    it('should return the cached recipe', async () => {
      serve([pancakesMetadata, pancakes]);
      await cacheInstance.refreshCache();

      expect(cacheInstance.getRecipe(pancakesId).recipeName).to.equal('Fluffy Pancakes');
    });

    it('should return undefined when the recipe is not cached', () => {
      expect(cacheInstance.getRecipe('missing')).to.be.undefined();
    });

    it('should return undefined for a name every object has', () => {
      expect(cacheInstance.getRecipe('constructor')).to.be.undefined();
    });
  });
});
