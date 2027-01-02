const recipesSerializer = require('../../../lib/serializers/recipes');

describe('Recipes Serializer', () => {
  const recipeId = 'some-recipe-id';
  const filename = 'some-filename';
  const recipeName = 'some-recipe-name';
  const filterMatchString = 'some match string';

  describe('#getRecipes', () => {
    describe('#toResponse', () => {
      it('should format the recipes array for the response', async () => {
        const recipes = [{
          recipeId,
          filename,
          name: recipeName,
          filterMatchString,
          keywords: ['some-keyword'],
          ingredientNames: ['some-ingredient-name'],
          optionalIngredientNames: ['some-optional-name'],
        }];

        const result = recipesSerializer.getRecipes.toResponse(recipes);

        expect(result).to.deep.equal([{
          recipeId,
          filename,
          recipeName,
          filterMatchString,
          keywords: ['some-keyword'],
          ingredientNames: ['some-ingredient-name'],
          optionalIngredientNames: ['some-optional-name'],
        }]);
      });

      it('should return an empty array when there are no recipes', async () => {
        expect(recipesSerializer.getRecipes.toResponse([])).to.deep.equal([]);
      });
    });
  });

  describe('#getRecipe', () => {
    const kindValueObj = {
      kind: 'some-kind',
      value: 'some-value',
    };
    const ingredients = [{
      quantity: kindValueObj,
      name: 'some-ingredient-name',
      notes: 'some-notes',
    }];
    const steps = [{
      id: 'some-id',
      text: 'some-text',
    }];
    const keywords = ['some-keyword'];
    const nutrition = {
      servingSize: {
        type: 'some-type',
        value: 'some-value',
      },
      calories: 'some-calories',
      fats: 'some-fats',
      carbohydrates: 'some-carbs',
      sugars: 'some-sugars',
      protein: 'some-protein',
    };

    describe('#toResponse', () => {
      it('should format the recipe for the response', async () => {
        const recipe = {
          recipeId,
          filename,
          recipeName,
          prep: kindValueObj,
          cook: kindValueObj,
          yield: kindValueObj,
          ingredients,
          steps,
          keywords,
          nutrition,
        };

        const result = recipesSerializer.getRecipe.toResponse(recipe);

        expect(result).to.deep.equal({
          recipeId,
          recipeName,
          prep: kindValueObj,
          cook: kindValueObj,
          yield: kindValueObj,
          ingredients,
          steps,
          keywords,
          nutrition,
        });
      });

      [{ name: 'Grandma' }, { name: 'Good Eats', url: 'https://example.com' }].forEach((source) => {
        it(`should pass on a source of ${JSON.stringify(source)}`, async () => {
          const result = recipesSerializer.getRecipe.toResponse({
            recipeId,
            recipeName,
            source,
            prep: kindValueObj,
            cook: kindValueObj,
            yield: kindValueObj,
            ingredients,
            steps,
            keywords,
            nutrition,
          });

          expect(result.source).to.deep.equal(source);
        });
      });

      it('should return an empty nutrition object when the recipe has none', async () => {
        const recipe = {
          recipeId,
          recipeName,
          prep: kindValueObj,
          cook: kindValueObj,
          yield: kindValueObj,
          ingredients,
          steps,
          keywords,
        };

        const result = recipesSerializer.getRecipe.toResponse(recipe);

        expect(result.nutrition).to.deep.equal({});
      });

      it('should return an empty serving size when the nutrition has none', async () => {
        const recipe = {
          recipeId,
          recipeName,
          prep: kindValueObj,
          cook: kindValueObj,
          yield: kindValueObj,
          ingredients,
          steps,
          keywords,
          nutrition: { calories: 'some-calories' },
        };

        const result = recipesSerializer.getRecipe.toResponse(recipe);

        expect(result.nutrition.servingSize).to.deep.equal({ type: '', value: null });
      });
    });
  });

  describe('#validateRecipe', () => {
    describe('#toResponse', () => {
      const anError = { path: 'recipeId', rule: 'recipeId', message: 'Use a UUID.', severity: 'error' };
      const aWarning = {
        path: 'keywords', rule: 'keywords', message: 'Use 2 to 5.', severity: 'warning',
      };

      it('should be valid when there are only warnings', () => {
        expect(recipesSerializer.validateRecipe.toResponse([aWarning]))
          .to.deep.equal({ valid: true, problems: [aWarning] });
      });

      it('should not be valid when there is an error', () => {
        expect(recipesSerializer.validateRecipe.toResponse([anError, aWarning]))
          .to.deep.equal({ valid: false, problems: [anError, aWarning] });
      });

      it('should send only the four fields of a problem', () => {
        expect(recipesSerializer.validateRecipe.toResponse([{ ...anError, extra: 1 }]).problems)
          .to.deep.equal([anError]);
      });

      it('should be valid with no problems', () => {
        expect(recipesSerializer.validateRecipe.toResponse([]))
          .to.deep.equal({ valid: true, problems: [] });
      });
    });
  });
});
