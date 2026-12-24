const { checkRecipe, fileNameFor } = require('../../../lib/helpers/recipe-standards');

const RECIPE_ID = '3f2b8c1e-9d4a-4b6e-8f1a-2c3d4e5f6a7b';

/** A recipe that meets every rule, with `overrides` replacing top-level keys. */
const aRecipe = (overrides = {}) => ({
  recipeId: RECIPE_ID,
  recipeName: 'Crispy Oven Fries',
  prep: { kind: 'minutes', value: 10 },
  cook: { kind: 'minutes', value: 30 },
  yield: { kind: 'servings', value: 4 },
  ingredients: [
    { name: 'Russet Potatoes', quantity: { kind: 'pounds', value: 2 }, notes: 'cut into wedges' },
    { name: 'Salt', quantity: { kind: '', value: 0 }, notes: 'to taste' },
  ],
  steps: [
    { id: 1, text: 'Heat the oven to 425°F.' },
    { id: 2, text: 'Bake for 25-30 minutes.' },
  ],
  keywords: ['potato', 'oven', 'side'],
  nutrition: {
    servingSize: { type: 'cup', value: 0.75 },
    calories: 225,
    fats: 9.4,
    carbohydrates: 32.6,
    sugars: 0,
    protein: 2.7,
  },
  ...overrides,
});

const withIngredient = ingredient => aRecipe({ ingredients: [ingredient] });
const anIngredient = (overrides = {}) => ({
  name: 'Russet Potatoes',
  quantity: { kind: 'pounds', value: 2 },
  notes: '',
  ...overrides,
});
const withStepText = text => aRecipe({ steps: [{ id: 1, text }] });
const withNutrition = overrides => aRecipe({ nutrition: { ...aRecipe().nutrition, ...overrides } });

/** `[severity, rule, path]` for each problem, to compare without the messages. */
const found = (recipe, existing, filename) => checkRecipe(recipe, existing, filename)
  .map(problem => [problem.severity, problem.rule, problem.path]);

describe('Recipe Standards', () => {
  describe('#checkRecipe', () => {
    it('should find nothing wrong with a recipe that meets every rule', () => {
      expect(checkRecipe(aRecipe())).to.deep.equal([]);
    });

    it('should give each problem a path, rule, message and severity', () => {
      expect(checkRecipe(aRecipe({ recipeName: '' }))).to.deep.equal([{
        path: 'recipeName',
        rule: 'recipeName',
        message: 'Give the recipe a name.',
        severity: 'error',
      }]);
    });

    it('should list the errors before the warnings', () => {
      const recipe = aRecipe({ keywords: ['one'], recipeId: 'not-a-uuid' });

      expect(found(recipe).map(([severity]) => severity)).to.deep.equal(['error', 'warning']);
    });

    describe('top-level keys', () => {
      it('should report a missing key', () => {
        const { keywords, ...recipe } = aRecipe(); // eslint-disable-line no-unused-vars

        expect(found(recipe)).to.deep.include(['error', 'top-level-keys', 'keywords']);
      });

      it('should report a key the standards do not use', () => {
        expect(found(aRecipe({ author: 'me' }))).to.deep.equal([['error', 'top-level-keys', 'author']]);
      });

      it('should report keys out of order', () => {
        const { recipeId, ...rest } = aRecipe();

        expect(found({ ...rest, recipeId })).to.deep.equal([['error', 'top-level-keys', '']]);
      });
    });

    describe('recipeId', () => {
      ['', 'not-a-uuid', RECIPE_ID.toUpperCase(), '3f2b8c1e-9d4a-1b6e-8f1a-2c3d4e5f6a7b', 12].forEach((recipeId) => {
        it(`should report ${JSON.stringify(recipeId)}`, () => {
          expect(found(aRecipe({ recipeId }))).to.deep.equal([['error', 'recipeId', 'recipeId']]);
        });
      });

      it('should report an id that another file uses', () => {
        const existing = [{ filename: 'other-recipe.json', recipeId: RECIPE_ID }];

        expect(checkRecipe(aRecipe(), existing)).to.deep.equal([{
          path: 'recipeId',
          rule: 'recipeId',
          message: 'The recipe in other-recipe.json uses this id. To edit that recipe, load other-recipe.json. Otherwise, use a new UUID.',
          severity: 'error',
        }]);
      });

      it('should accept the id of the file this recipe replaces, and warn that it replaces it', () => {
        const existing = [{ filename: 'crispy-oven-fries.json', recipeId: RECIPE_ID }];

        expect(found(aRecipe(), existing)).to.deep.equal([['warning', 'file-name', 'recipeName']]);
      });

      describe('when the recipe was loaded from a file', () => {
        const existing = [{ filename: 'apple-sauce.json', recipeId: RECIPE_ID }];
        const applesauce = aRecipe({ recipeName: 'Applesauce' });

        it('should accept the id of that file, though the name gives another file', () => {
          expect(found(applesauce, existing, 'apple-sauce.json')).to.deep.equal([
            ['warning', 'file-name', 'recipeName'],
            ['warning', 'file-name', 'recipeName'],
          ]);
        });

        it('should warn that the name and the file name do not match', () => {
          const [mismatch] = checkRecipe(applesauce, [], 'apple-sauce.json');

          expect(mismatch.message).to.equal('The file is apple-sauce.json, but the name gives '
            + 'applesauce.json. Make the name and the file name match.');
        });

        it('should name the file to load when another file uses the id', () => {
          const problems = checkRecipe(aRecipe(), existing, 'crispy-oven-fries.json')
            .map(problem => problem.message);

          expect(problems).to.deep.equal(['The recipe in apple-sauce.json uses this id. '
            + 'To edit that recipe, load apple-sauce.json. Otherwise, use a new UUID.']);
        });

        it('should still report an id that a different file uses', () => {
          expect(found(applesauce, existing, 'applesauce.json')).to.deep.equal([['error', 'recipeId', 'recipeId']]);
        });
      });

      it('should report a reused id when the recipe has no name', () => {
        const existing = [{ filename: 'other-recipe.json', recipeId: RECIPE_ID }];

        expect(found(aRecipe({ recipeName: '' }), existing)).to.deep.equal([
          ['error', 'recipeId', 'recipeId'],
          ['error', 'recipeName', 'recipeName'],
        ]);
      });
    });

    describe('recipeName', () => {
      [undefined, '', '   ', 7].forEach((recipeName) => {
        it(`should report ${JSON.stringify(recipeName)} as an error`, () => {
          expect(found(aRecipe({ recipeName }))).to.deep.include(['error', 'recipeName', 'recipeName']);
        });
      });

      it('should warn about a name that is not in title case', () => {
        expect(found(aRecipe({ recipeName: 'crispy oven fries' })))
          .to.deep.equal([['warning', 'recipeName', 'recipeName']]);
      });

      it('should allow small words in lowercase after the first word', () => {
        expect(found(aRecipe({ recipeName: 'Pasta with Peas and Ham' }))).to.deep.equal([]);
      });

      it('should warn about a small word in lowercase as the first word', () => {
        expect(found(aRecipe({ recipeName: 'the Best Fries' })))
          .to.deep.equal([['warning', 'recipeName', 'recipeName']]);
      });

      it('should warn that a recipe replaces a file of the same name, and say the list may be old', () => {
        const [problem] = checkRecipe(aRecipe({ recipeId: 'a1b2c3d4-0000-4000-8000-000000000000' }), [
          { filename: 'crispy-oven-fries.json', recipeId: RECIPE_ID },
        ]);

        expect(problem.message).to.equal('crispy-oven-fries.json exists. This recipe replaces it. '
          + 'The service reads the recipes once a day, so a recipe added today may not show here.');
      });
    });

    describe('source', () => {
      /** `source` in its place in the key order, after the name. */
      const withSource = (source) => {
        const { recipeId, recipeName, ...rest } = aRecipe();
        return {
          recipeId, recipeName, source, ...rest,
        };
      };

      [{ name: 'Grandma' }, { name: 'Good Eats', url: 'https://example.com/fries' }].forEach((source) => {
        it(`should accept ${JSON.stringify(source)}`, () => {
          expect(found(withSource(source))).to.deep.equal([]);
        });
      });

      it('should report a source out of its place', () => {
        expect(found(aRecipe({ source: { name: 'Grandma' } }))).to.deep.equal([['error', 'top-level-keys', '']]);
      });

      ['Grandma', null, ['Grandma']].forEach((source) => {
        it(`should report ${JSON.stringify(source)}, which is not an object`, () => {
          expect(found(withSource(source))).to.deep.equal([['error', 'source', 'source']]);
        });
      });

      [undefined, '', '  ', 7].forEach((name) => {
        it(`should report a name of ${JSON.stringify(name)}`, () => {
          expect(found(withSource({ name }))).to.deep.equal([['error', 'source', 'source.name']]);
        });
      });

      ['', 'example.com/fries', 'javascript:alert(1)', ' https://example.com', 7, null].forEach((url) => {
        it(`should report a url of ${JSON.stringify(url)}`, () => {
          expect(found(withSource({ name: 'Good Eats', url }))).to.deep.equal([['error', 'source', 'source.url']]);
        });
      });

      it('should report a key the standards do not use', () => {
        expect(found(withSource({ name: 'Good Eats', page: 12 }))).to.deep.equal([['error', 'source', 'source.page']]);
      });
    });

    describe('prep and cook', () => {
      ['prep', 'cook'].forEach((key) => {
        it(`should report a ${key} that is not an object`, () => {
          expect(found(aRecipe({ [key]: 10 }))).to.deep.equal([['error', 'prep-and-cook', key]]);
        });

        it(`should report a ${key} kind other than minutes or hours`, () => {
          expect(found(aRecipe({ [key]: { kind: 'minute', value: 1 } })))
            .to.deep.equal([['error', 'prep-and-cook', `${key}.kind`]]);
        });

        ['10', -1, null].forEach((value) => {
          it(`should report a ${key} value of ${JSON.stringify(value)}`, () => {
            expect(found(aRecipe({ [key]: { kind: 'hours', value } })))
              .to.deep.equal([['error', 'prep-and-cook', `${key}.value`]]);
          });
        });
      });

      it('should accept a cook time of 0', () => {
        expect(found(aRecipe({ cook: { kind: 'minutes', value: 0 } }))).to.deep.equal([]);
      });
    });

    describe('yield', () => {
      it('should report a yield that is not an object', () => {
        expect(found(aRecipe({ yield: 4 }))).to.deep.equal([['error', 'yield', 'yield']]);
      });

      it('should report an empty kind', () => {
        expect(found(aRecipe({ yield: { kind: '', value: 4 } }))).to.deep.equal([['error', 'yield', 'yield.kind']]);
      });

      ['Servings', ' servings'].forEach((kind) => {
        it(`should report "${kind}"`, () => {
          expect(found(aRecipe({ yield: { kind, value: 4 } }))).to.deep.equal([['error', 'yield', 'yield.kind']]);
        });
      });

      it('should warn about a kind that may be singular', () => {
        expect(found(aRecipe({ yield: { kind: 'loaf', value: 1 } })))
          .to.deep.equal([['warning', 'yield', 'yield.kind']]);
      });

      [0, '4'].forEach((value) => {
        it(`should report a value of ${JSON.stringify(value)}`, () => {
          expect(found(aRecipe({ yield: { kind: 'servings', value } })))
            .to.deep.equal([['error', 'yield', 'yield.value']]);
        });
      });
    });

    describe('ingredients', () => {
      [undefined, [], 'flour'].forEach((ingredients) => {
        it(`should report ${JSON.stringify(ingredients)}`, () => {
          expect(found(aRecipe({ ingredients }))).to.deep.include(['error', 'ingredients', 'ingredients']);
        });
      });

      it('should report an ingredient that is not an object', () => {
        expect(found(withIngredient('flour'))).to.deep.equal([['error', 'ingredients', 'ingredients[0]']]);
      });

      it('should report an ingredient with no name', () => {
        expect(found(withIngredient(anIngredient({ name: '' }))))
          .to.deep.equal([['error', 'ingredients.name', 'ingredients[0].name']]);
      });

      it('should warn about a name that is not in title case', () => {
        expect(found(withIngredient(anIngredient({ name: 'ground black pepper' }))))
          .to.deep.equal([['warning', 'ingredients.name', 'ingredients[0].name']]);
      });

      it('should report a quantity that is not an object', () => {
        expect(found(withIngredient(anIngredient({ quantity: 2 }))))
          .to.deep.equal([['error', 'ingredients', 'ingredients[0].quantity']]);
      });

      ['2', '', -1, null].forEach((value) => {
        it(`should report a quantity value of ${JSON.stringify(value)}`, () => {
          expect(found(withIngredient(anIngredient({ quantity: { kind: 'cups', value } }))))
            .to.deep.equal([['error', 'ingredients.quantity.value', 'ingredients[0].quantity.value']]);
        });
      });

      it('should accept a quantity value of 0, for an amount to taste', () => {
        expect(found(withIngredient(anIngredient({ quantity: { kind: '', value: 0 } })))).to.deep.equal([]);
      });

      it('should warn about a value with more than two decimal places', () => {
        expect(found(withIngredient(anIngredient({ quantity: { kind: 'cups', value: 0.333 } }))))
          .to.deep.equal([['warning', 'ingredients.quantity.value', 'ingredients[0].quantity.value']]);
      });

      [undefined, 2].forEach((kind) => {
        it(`should report a kind of ${JSON.stringify(kind)}`, () => {
          expect(found(withIngredient(anIngredient({ quantity: { kind, value: 2 } }))))
            .to.deep.equal([['error', 'ingredients.quantity.kind', 'ingredients[0].quantity.kind']]);
        });
      });

      ['Cups', 'cups ', 'tsp', 'lbs', 'fl oz'].forEach((kind) => {
        it(`should report a kind of "${kind}"`, () => {
          expect(found(withIngredient(anIngredient({ quantity: { kind, value: 2 } }))))
            .to.deep.equal([['error', 'ingredients.quantity.kind', 'ingredients[0].quantity.kind']]);
        });
      });

      it('should name the full unit for an abbreviation', () => {
        const [problem] = checkRecipe(withIngredient(anIngredient({ quantity: { kind: 'tbsp', value: 2 } })));

        expect(problem.message).to.equal('Write "tablespoons", not "tbsp".');
      });

      ['cup', 'clove', '4 oz'].forEach((kind) => {
        it(`should warn that "${kind}" may be singular`, () => {
          expect(found(withIngredient(anIngredient({ quantity: { kind, value: 1 } }))))
            .to.deep.equal([['warning', 'ingredients.quantity.kind', 'ingredients[0].quantity.kind']]);
        });
      });

      ['', 'large', 'medium', 'small', 'fluid ounces', 'pinches'].forEach((kind) => {
        it(`should accept a kind of "${kind}"`, () => {
          const recipe = withIngredient(anIngredient({ quantity: { kind, value: 1 } }));

          expect(found(recipe)).to.deep.equal([]);
        });
      });

      it('should report notes that are not text', () => {
        expect(found(withIngredient(anIngredient({ notes: undefined }))))
          .to.deep.equal([['error', 'ingredients.notes', 'ingredients[0].notes']]);
      });

      it('should warn about notes that are not lowercase', () => {
        expect(found(withIngredient(anIngredient({ notes: 'Diced' }))))
          .to.deep.equal([['warning', 'ingredients.notes', 'ingredients[0].notes']]);
      });

      it('should give the path of the ingredient that has the problem', () => {
        const recipe = aRecipe({ ingredients: [anIngredient(), anIngredient({ name: '' })] });

        expect(found(recipe)).to.deep.equal([['error', 'ingredients.name', 'ingredients[1].name']]);
      });
    });

    describe('steps', () => {
      [undefined, []].forEach((steps) => {
        it(`should report ${JSON.stringify(steps)}`, () => {
          expect(found(aRecipe({ steps }))).to.deep.include(['error', 'steps', 'steps']);
        });
      });

      it('should report a step that is not an object', () => {
        expect(found(aRecipe({ steps: ['Mix it.'] }))).to.deep.equal([['error', 'steps', 'steps[0]']]);
      });

      it('should report steps numbered from 0 once, at the first wrong step', () => {
        const steps = [{ id: 0, text: 'Mix.' }, { id: 1, text: 'Bake.' }, { id: 2, text: 'Serve.' }];

        expect(found(aRecipe({ steps }))).to.deep.equal([['error', 'steps', 'steps[0].id']]);
      });

      it('should report a gap in the numbers', () => {
        const steps = [{ id: 1, text: 'Mix.' }, { id: 3, text: 'Bake.' }];

        expect(found(aRecipe({ steps }))).to.deep.equal([['error', 'steps', 'steps[1].id']]);
      });

      it('should report a step with no text', () => {
        expect(found(withStepText(' '))).to.deep.equal([['error', 'steps', 'steps[0].text']]);
      });

      it('should warn about a step with no full stop', () => {
        expect(found(withStepText('Mix it'))).to.deep.equal([['warning', 'steps', 'steps[0].text']]);
      });

      ['Bake at 350 F.', 'Bake at 350F.', 'Bake at 350 degrees F.', 'Bake at 350° F.'].forEach((text) => {
        it(`should warn about the temperature in "${text}"`, () => {
          expect(found(withStepText(text))).to.deep.equal([['warning', 'steps', 'steps[0].text']]);
        });
      });

      ['Bake at 400°F.', 'Add 2 Fresh eggs.'].forEach((text) => {
        it(`should accept "${text}"`, () => {
          expect(found(withStepText(text))).to.deep.equal([]);
        });
      });

      [
        'Bake for 15 to 20 minutes.',
        'Bake for 15–20 minutes.',
        'Bake for 15 - 20 minutes.',
      ].forEach((text) => {
        it(`should warn about the range in "${text}"`, () => {
          expect(found(withStepText(text))).to.deep.equal([['warning', 'steps', 'steps[0].text']]);
        });
      });

      it('should warn about a range with the highest time first', () => {
        const [problem] = checkRecipe(withStepText('Bake for 20-15 minutes.'));

        expect(problem.message).to.equal('Put the lowest time first, e.g. 15-20 minutes.');
      });
    });

    describe('amounts in steps', () => {
      ['Add the {{0.5 cups}} milk.', 'Add {{4}} eggs.', 'Add {{2 15 oz cans}} beans.', 'Add {{0.33 cups}} oil and {{2 large}} eggs.'].forEach((text) => {
        it(`should accept "${text}"`, () => {
          expect(found(withStepText(text))).to.deep.equal([]);
        });
      });

      ['Add {{half cup}} milk.', 'Add {{}} milk.', 'Add {{0 cups}} milk.', 'Add {{1/2 cups}} milk.', 'Add {{0.5  cups}} milk.',
        'Add {{ 0.5 cups }} milk.', 'Add {{0.5 cups milk.', 'Add 0.5 cups}} milk.', 'Add {{0.5 Cups}} milk.', 'Add {{2 tbsp}} milk.'].forEach((text) => {
        it(`should report "${text}"`, () => {
          expect(found(withStepText(text))).to.deep.equal([['error', 'steps', 'steps[0].text']]);
        });
      });

      it('should warn about a singular unit', () => {
        expect(found(withStepText('Add {{0.5 cup}} milk.'))).to.deep.equal([['warning', 'steps', 'steps[0].text']]);
      });
    });

    describe('keywords', () => {
      [undefined, 'potato', ['potato', '']].forEach((keywords) => {
        it(`should report ${JSON.stringify(keywords)}`, () => {
          expect(found(aRecipe({ keywords }))).to.deep.include(['error', 'keywords', 'keywords']);
        });
      });

      [['one'], ['a', 'b', 'c', 'd', 'e', 'f']].forEach((keywords) => {
        it(`should warn about ${keywords.length} keywords`, () => {
          expect(found(aRecipe({ keywords }))).to.deep.equal([['warning', 'keywords', 'keywords']]);
        });
      });

      it('should warn about a keyword that is not lowercase', () => {
        expect(found(aRecipe({ keywords: ['potato', 'Thai'] }))).to.deep.equal([['warning', 'keywords', 'keywords[1]']]);
      });
    });

    describe('nutrition', () => {
      [undefined, [], 'none'].forEach((nutrition) => {
        it(`should report ${JSON.stringify(nutrition)}`, () => {
          expect(found(aRecipe({ nutrition }))).to.deep.include(['error', 'nutrition', 'nutrition']);
        });
      });

      it('should report each missing key of an empty block', () => {
        expect(found(aRecipe({ nutrition: {} })).map(([, , path]) => path)).to.deep.equal([
          'nutrition.servingSize', 'nutrition.calories', 'nutrition.fats', 'nutrition.carbohydrates',
          'nutrition.sugars', 'nutrition.protein',
        ]);
      });

      it('should report a key the standards do not use', () => {
        expect(found(withNutrition({ fiber: 2 }))).to.deep.equal([['error', 'nutrition', 'nutrition.fiber']]);
      });

      ['calories', 'fats', 'carbohydrates', 'sugars', 'protein'].forEach((key) => {
        [null, '9', -1].forEach((value) => {
          it(`should report ${key} of ${JSON.stringify(value)}`, () => {
            expect(found(withNutrition({ [key]: value }))).to.deep.equal([['error', 'nutrition', `nutrition.${key}`]]);
          });
        });
      });

      it('should report a serving size that is not an object', () => {
        expect(found(withNutrition({ servingSize: 1 })))
          .to.deep.equal([['error', 'nutrition', 'nutrition.servingSize']]);
      });

      ['', 'Cup', ' cup'].forEach((type) => {
        it(`should report a serving size type of "${type}"`, () => {
          expect(found(withNutrition({ servingSize: { type, value: 1 } })))
            .to.deep.equal([['error', 'nutrition', 'nutrition.servingSize.type']]);
        });
      });

      it('should warn about a serving size type that may be plural', () => {
        expect(found(withNutrition({ servingSize: { type: 'cups', value: 1 } })))
          .to.deep.equal([['warning', 'nutrition', 'nutrition.servingSize.type']]);
      });

      it('should accept a singular type that ends in "ss"', () => {
        expect(found(withNutrition({ servingSize: { type: 'glass', value: 1 } }))).to.deep.equal([]);
      });

      [0, null, '1'].forEach((value) => {
        it(`should report a serving size value of ${JSON.stringify(value)}`, () => {
          expect(found(withNutrition({ servingSize: { type: 'cup', value } })))
            .to.deep.equal([['error', 'nutrition', 'nutrition.servingSize.value']]);
        });
      });
    });
  });

  describe('#fileNameFor', () => {
    [
      ['Crispy Oven Fries', 'crispy-oven-fries.json'],
      ['  Mac & Cheese  ', 'mac-cheese.json'],
      ['Jell-O Shots!', 'jell-o-shots.json'],
    ].forEach(([recipeName, fileName]) => {
      it(`should make "${fileName}" from "${recipeName}"`, () => {
        expect(fileNameFor(recipeName)).to.equal(fileName);
      });
    });
  });
});
