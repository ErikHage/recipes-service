const { scaleRecipe } = require('../../../lib/helpers/recipe-scaler');

const aRecipe = (ingredients, recipeYield = { kind: 'servings', value: 4 }) => ({
  recipeId: 'some-recipe-id',
  recipeName: 'Some Recipe',
  yield: recipeYield,
  ingredients: ingredients.map(([value, kind], i) => ({
    quantity: { kind, value },
    name: `ingredient-${i}`,
    notes: 'some notes',
  })),
  steps: [{ id: 1, text: 'Mix' }],
  nutrition: { calories: 100 },
});

/** Scales one ingredient and returns its quantity. */
const scaled = (value, kind, scale) => scaleRecipe(aRecipe([[value, kind]]), scale)
  .ingredients[0].quantity;

describe('Recipe Scaler', () => {
  describe('#scaleRecipe', () => {
    describe('at scale 1', () => {
      it('should return the recipe as saved', () => {
        const recipe = aRecipe([['0.5', 'cups'], ['1/2', 'cups'], [4, 'tablespoons'], ['', '']]);

        expect(scaleRecipe(recipe, 1)).to.equal(recipe);
      });
    });

    describe('when converting volume', () => {
      it('should move tablespoons to cups when they make a quarter cup', () => {
        expect(scaled(2, 'tablespoons', 2)).to.deep.equal({ kind: 'cups', value: 0.25 });
      });

      it('should keep tablespoons that make no measurable part of a cup', () => {
        expect(scaled(3, 'tablespoons', 2)).to.deep.equal({ kind: 'tablespoons', value: 6 });
      });

      it('should move teaspoons to tablespoons when they make a whole tablespoon', () => {
        expect(scaled(1, 'teaspoons', 3)).to.deep.equal({ kind: 'tablespoons', value: 1 });
      });

      it('should move teaspoons to tablespoons in half-tablespoon steps', () => {
        expect(scaled(1.5, 'teaspoons', 3)).to.deep.equal({ kind: 'tablespoons', value: 1.5 });
      });

      it('should keep teaspoons that make less than a tablespoon', () => {
        expect(scaled(0.5, 'teaspoons', 3)).to.deep.equal({ kind: 'teaspoons', value: 1.5 });
      });

      it('should keep teaspoons that make no half-tablespoon step', () => {
        expect(scaled(2.5, 'teaspoons', 2)).to.deep.equal({ kind: 'teaspoons', value: 5 });
      });

      it('should prefer cups over tablespoons when both fit', () => {
        expect(scaled(8, 'teaspoons', 3)).to.deep.equal({ kind: 'cups', value: 0.5 });
      });

      it('should move an amount to thirds of a cup', () => {
        expect(scaled(8, 'teaspoons', 2)).to.deep.equal({ kind: 'cups', value: 0.33 });
      });

      it('should not convert cups up to quarts', () => {
        expect(scaled(4, 'cups', 2)).to.deep.equal({ kind: 'cups', value: 8 });
      });

      it('should multiply quarts, pints and gallons without converting them', () => {
        expect(scaled(1, 'quarts', 2)).to.deep.equal({ kind: 'quarts', value: 2 });
        expect(scaled(1, 'pints', 3)).to.deep.equal({ kind: 'pints', value: 3 });
        expect(scaled(1, 'gallons', 2)).to.deep.equal({ kind: 'gallons', value: 2 });
      });
    });

    describe('when converting fluid ounces', () => {
      it('should move fluid ounces to cups when they make a measurable part of one', () => {
        expect(scaled(4, 'fluid ounces', 2)).to.deep.equal({ kind: 'cups', value: 1 });
      });

      it('should keep fluid ounces that make no measurable part of a cup', () => {
        expect(scaled(3, 'fluid ounces', 3)).to.deep.equal({ kind: 'fluid ounces', value: 9 });
      });

      it('should never convert fluid ounces down to tablespoons', () => {
        expect(scaled(1, 'fluid ounces', 3)).to.deep.equal({ kind: 'fluid ounces', value: 3 });
      });

      it('should never convert tablespoons into fluid ounces', () => {
        expect(scaled(1, 'tablespoons', 2)).to.deep.equal({ kind: 'tablespoons', value: 2 });
      });
    });

    describe('when converting weight', () => {
      it('should move ounces to pounds at a whole pound', () => {
        expect(scaled(8, 'ounces', 2)).to.deep.equal({ kind: 'pounds', value: 1 });
      });

      it('should move ounces to pounds in quarter-pound steps', () => {
        expect(scaled(10, 'ounces', 2)).to.deep.equal({ kind: 'pounds', value: 1.25 });
      });

      it('should keep ounces under a pound', () => {
        expect(scaled(6, 'ounces', 2)).to.deep.equal({ kind: 'ounces', value: 12 });
      });

      it('should keep ounces that make no quarter-pound step', () => {
        expect(scaled(7, 'ounces', 3)).to.deep.equal({ kind: 'ounces', value: 21 });
      });

      it('should multiply grams without converting them', () => {
        expect(scaled(100, 'grams', 3)).to.deep.equal({ kind: 'grams', value: 300 });
      });
    });

    describe('when the kind is not a unit', () => {
      it('should multiply the value and keep the kind', () => {
        expect(scaled(2, 'large', 3)).to.deep.equal({ kind: 'large', value: 6 });
        expect(scaled('2', '15 oz cans', 2)).to.deep.equal({ kind: '15 oz cans', value: 4 });
        expect(scaled(6, '', 2)).to.deep.equal({ kind: '', value: 12 });
      });
    });

    describe('when the value cannot be scaled', () => {
      it('should leave a blank value as it is', () => {
        expect(scaled('', '', 2)).to.deep.equal({ kind: '', value: '' });
        expect(scaled('', 'garnish', 3)).to.deep.equal({ kind: 'garnish', value: '' });
      });

      it('should leave a value that is not a number as it is', () => {
        expect(scaled('to taste', 'teaspoons', 2)).to.deep.equal({ kind: 'teaspoons', value: 'to taste' });
      });

      it('should leave a missing value as it is', () => {
        expect(scaled(undefined, 'cups', 2)).to.deep.equal({ kind: 'cups', value: undefined });
      });
    });

    describe('when reading values and kinds', () => {
      it('should return a numeric string as a number', () => {
        expect(scaled('0.5', 'cups', 2)).to.deep.equal({ kind: 'cups', value: 1 });
      });

      it('should read thirds written as two decimal places', () => {
        expect(scaled(0.33, 'cups', 3)).to.deep.equal({ kind: 'cups', value: 1 });
        expect(scaled('0.67', 'cups', 3)).to.deep.equal({ kind: 'cups', value: 2 });
        expect(scaled(0.333, 'cups', 2)).to.deep.equal({ kind: 'cups', value: 0.67 });
      });

      it('should read eighths written as two decimal places', () => {
        expect(scaled(0.13, 'teaspoons', 2)).to.deep.equal({ kind: 'teaspoons', value: 0.25 });
      });

      it('should leave values that are not near an eighth or a third', () => {
        expect(scaled(0.1, 'cups', 3)).to.deep.equal({ kind: 'cups', value: 0.3 });
      });

      it('should match a unit in any case, singular or plural', () => {
        expect(scaled(2, 'Tablespoon', 2)).to.deep.equal({ kind: 'cups', value: 0.25 });
        expect(scaled(4, 'Fluid Ounce', 2)).to.deep.equal({ kind: 'cups', value: 1 });
      });

      it('should keep the original kind when a unit is not converted', () => {
        expect(scaled(1, 'cup', 2)).to.deep.equal({ kind: 'cup', value: 2 });
      });

      it('should treat a kind that is not a string as freeform', () => {
        expect(scaled(2, undefined, 2)).to.deep.equal({ kind: undefined, value: 4 });
      });
    });

    describe('when reading fractions', () => {
      it('should read a simple fraction', () => {
        expect(scaled('1/2', 'cups', 2)).to.deep.equal({ kind: 'cups', value: 1 });
        expect(scaled('3/4', 'cups', 3)).to.deep.equal({ kind: 'cups', value: 2.25 });
      });

      it('should read an improper fraction', () => {
        expect(scaled('3/2', 'cups', 2)).to.deep.equal({ kind: 'cups', value: 3 });
      });

      it('should read a fraction of nothing as zero', () => {
        expect(scaled('0/4', 'cups', 2)).to.deep.equal({ kind: 'cups', value: 0 });
      });

      it('should read a whole number and a fraction', () => {
        expect(scaled('1 1/2', 'cups', 2)).to.deep.equal({ kind: 'cups', value: 3 });
      });

      it('should allow more than one space between the whole number and the fraction', () => {
        expect(scaled('1   1/2', 'cups', 2)).to.deep.equal({ kind: 'cups', value: 3 });
      });

      it('should allow spaces before and after a fraction', () => {
        expect(scaled(' 1/2 ', 'cups', 2)).to.deep.equal({ kind: 'cups', value: 1 });
        expect(scaled('  2 1/4  ', 'cups', 2)).to.deep.equal({ kind: 'cups', value: 4.5 });
      });

      it('should snap a fraction to a third before multiplying it', () => {
        expect(scaled('1/3', 'cups', 3)).to.deep.equal({ kind: 'cups', value: 1 });
        expect(scaled('1 2/3', 'cups', 3)).to.deep.equal({ kind: 'cups', value: 5 });
      });

      it('should convert a scaled fraction to a larger unit', () => {
        expect(scaled('1/2', 'tablespoons', 2)).to.deep.equal({ kind: 'tablespoons', value: 1 });
        expect(scaled('1/3', 'teaspoons', 3)).to.deep.equal({ kind: 'teaspoons', value: 1 });
        expect(scaled('1 1/2', 'teaspoons', 2)).to.deep.equal({ kind: 'tablespoons', value: 1 });
      });

      [
        ['a zero denominator', '1/0'],
        ['a zero denominator after a whole number', '1 1/0'],
        ['a negative fraction', '-1/2'],
        ['a negative whole number and a fraction', '-1 1/2'],
        ['a fraction with a plus sign', '+1/2'],
        ['a fraction followed by text', '1/2 cup'],
        ['text followed by a fraction', 'about 1/2'],
        ['spaces around the slash', '1 / 2'],
        ['a decimal in the fraction', '1.5/2'],
        ['a hyphen between the whole number and the fraction', '1-1/2'],
        ['an improper fraction after a whole number', '1 3/2'],
        ['a fraction of zero after a whole number', '1 0/2'],
        ['two slashes', '1/2/3'],
        ['a slash with no numerator', '/2'],
        ['a slash with no denominator', '1/'],
        ['a vulgar fraction character', '½'],
        ['a whole number and a vulgar fraction character', '1½'],
      ].forEach(([description, value]) => {
        it(`should leave ${description} (${JSON.stringify(value)}) as it is`, () => {
          expect(scaled(value, 'cups', 2)).to.deep.equal({ kind: 'cups', value });
        });
      });
    });

    describe('when scaling the yield', () => {
      it('should multiply the yield and keep its kind', () => {
        const result = scaleRecipe(aRecipe([], { kind: 'servings', value: 4 }), 3);

        expect(result.yield).to.deep.equal({ kind: 'servings', value: 12 });
      });

      it('should not convert a yield given in units', () => {
        const result = scaleRecipe(aRecipe([], { kind: 'Tablespoons', value: 12 }), 2);

        expect(result.yield).to.deep.equal({ kind: 'Tablespoons', value: 24 });
      });

      it('should read a yield of a third', () => {
        const result = scaleRecipe(aRecipe([], { kind: 'cup', value: 0.67 }), 3);

        expect(result.yield).to.deep.equal({ kind: 'cup', value: 2 });
      });

      it('should read a fraction yield', () => {
        const result = scaleRecipe(aRecipe([], { kind: 'loaves', value: '1 1/2' }), 2);

        expect(result.yield).to.deep.equal({ kind: 'loaves', value: 3 });
      });

      it('should snap a fraction yield to a third', () => {
        const result = scaleRecipe(aRecipe([], { kind: 'cups', value: '2/3' }), 3);

        expect(result.yield).to.deep.equal({ kind: 'cups', value: 2 });
      });

      it('should leave a yield that cannot be scaled as it is', () => {
        const result = scaleRecipe(aRecipe([], { kind: 'servings', value: '' }), 2);

        expect(result.yield).to.deep.equal({ kind: 'servings', value: '' });
      });
    });

    describe('when scaling a whole recipe', () => {
      it('should keep everything but the quantities and the yield', () => {
        const recipe = aRecipe([[2, 'cups']]);

        const result = scaleRecipe(recipe, 2);

        expect(result).to.deep.equal({
          ...recipe,
          yield: { kind: 'servings', value: 8 },
          ingredients: [{
            quantity: { kind: 'cups', value: 4 },
            name: 'ingredient-0',
            notes: 'some notes',
          }],
        });
      });

      it('should not change the recipe it was given', () => {
        const recipe = aRecipe([[2, 'tablespoons'], ['0.5', 'cups'], ['', '']]);
        const before = JSON.parse(JSON.stringify(recipe));

        scaleRecipe(recipe, 3);

        expect(recipe).to.deep.equal(before);
      });
    });
  });
});
