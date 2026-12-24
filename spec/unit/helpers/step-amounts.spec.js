const { readMarkers, renderSteps } = require('../../../lib/helpers/step-amounts');

const aRecipe = (text) => ({ recipeName: 'Some Recipe', steps: [{ id: 1, text }] });

const rendered = (text, scale = 1) => renderSteps(aRecipe(text), scale).steps[0].text;

describe('Step Amounts', () => {
  describe('#renderSteps', () => {
    [
      ['{{0.5 cups}}', '1/2 cup'],
      ['{{1 cups}}', '1 cup'],
      ['{{1.5 cups}}', '1 1/2 cups'],
      ['{{0.33 cups}}', '1/3 cup'],
      ['{{0.67 cups}}', '2/3 cup'],
      ['{{0.667 cups}}', '2/3 cup'],
      ['{{2.33 cups}}', '2 1/3 cups'],
      ['{{0.99 cups}}', '1 cup'],
      ['{{0.125 teaspoons}}', '1/8 teaspoon'],
      ['{{0.375 cups}}', '3/8 cup'],
      ['{{1.125 cups}}', '1 1/8 cups'],
      ['{{0.01 teaspoons}}', '0.01 teaspoon'],
      ['{{4.4 ounces}}', '4.4 ounces'],
      ['{{12.5 grams}}', '12.5 grams'],
      ['{{4}}', '4'],
      ['{{0.5}}', '1/2'],
      ['{{2 large}}', '2 large'],
      ['{{1 cloves}}', '1 clove'],
      ['{{1 pinches}}', '1 pinch'],
      ['{{1 dashes}}', '1 dash'],
      ['{{1 boxes}}', '1 box'],
      ['{{1 leaves}}', '1 leaf'],
      ['{{1 large strips}}', '1 large strip'],
      ['{{1 large eggs}}', '1 large egg'],
      ['{{1 potatoes}}', '1 potato'],
      ['{{1 berries}}', '1 berry'],
      ['{{1 chicken patties}}', '1 chicken patty'],
      ['{{1 cookies}}', '1 cookie'],
      ['{{1 brownies}}', '1 brownie'],
      ['{{1 pies}}', '1 pie'],
      ['{{2 berries}}', '2 berries'],
      ['{{2 15 oz cans}}', '2 15 oz cans'],
    ].forEach(([marker, expected]) => {
      it(`should write ${marker} as "${expected}"`, () => {
        expect(rendered(marker)).to.equal(expected);
      });
    });

    [
      ['{{0.5 cups}}', 2, '1 cup'],
      ['{{2 tablespoons}}', 2, '1/4 cup'],
      ['{{3 tablespoons}}', 2, '6 tablespoons'],
      ['{{0.33 cups}}', 3, '1 cup'],
      ['{{1.125 cups}}', 3, '3 3/8 cups'],
      ['{{1 large}}', 3, '3 large'],
      ['{{4}}', 3, '12'],
    ].forEach(([marker, scale, expected]) => {
      it(`should write ${marker} at scale ${scale} as "${expected}"`, () => {
        expect(rendered(marker, scale)).to.equal(expected);
      });
    });

    it('should keep the unit at scale 1', () => {
      expect(rendered('{{4 tablespoons}}')).to.equal('4 tablespoons');
    });

    it('should write out every marker and leave the other text alone', () => {
      expect(rendered('Mix {{2 cups}} flour and {{1 teaspoons}} salt. Add 1 tablespoon at a time.', 2))
        .to.equal('Mix 4 cups flour and 2 teaspoons salt. Add 1 tablespoon at a time.');
    });

    it('should drop the braces of a marker that is not an amount', () => {
      expect(rendered('Add {{half cup}} milk.', 2)).to.equal('Add half cup milk.');
    });

    [
      ['Add {{0.5 cups milk.', 'Add 0.5 cups milk.'],
      ['Add 0.5 cups}} milk.', 'Add 0.5 cups milk.'],
      ['Add {{0.5 cups\n}} milk.', 'Add 0.5 cups\n milk.'],
      ['Add {{1 cups flour and {{2 cups}} milk.', 'Add 1 cups flour and 2 cups milk.'],
      ['Add {{{1 cups}}} milk.', 'Add 1 cup milk.'],
      ['Add {1 cups} milk.', 'Add 1 cups milk.'],
    ].forEach(([text, expected]) => {
      it(`should show no braces for ${JSON.stringify(text)}`, () => {
        expect(rendered(text)).to.equal(expected);
      });
    });

    it('should leave a step without text as it is', () => {
      expect(rendered(undefined)).to.equal(undefined);
    });

    it('should not change the recipe it was given', () => {
      const recipe = aRecipe('Add {{2 cups}} milk.');

      renderSteps(recipe, 2);

      expect(recipe).to.deep.equal(aRecipe('Add {{2 cups}} milk.'));
    });
  });

  describe('#readMarkers', () => {
    it('should list the amounts and what is not an amount', () => {
      expect(readMarkers('Add {{2 cups}} milk, {{4}} eggs, {{some}} salt and {{1 cups oil.')).to.deep.equal({
        amounts: [{ kind: 'cups', value: 2 }, { kind: '', value: 4 }],
        malformed: ['{{some}}', '{{'],
      });
    });

    it('should list the braces left outside a marker', () => {
      expect(readMarkers('Add {{1 cups flour and {{2 cups}} milk, or {{{3 cups}}}.')).to.deep.equal({
        amounts: [{ kind: 'cups', value: 2 }, { kind: 'cups', value: 3 }],
        malformed: ['{{', '{', '}'],
      });
    });
  });
});
