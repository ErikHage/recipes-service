const { randomBytes, randomUUID } = require('crypto');

/**
 * A recipe as the recipe editor sends it to be checked: one that meets every
 * rule in my-recipes' STANDARDS.md, unless a flaw is asked for.
 *
 * The rules are re-stated here, not imported from lib/, so a change to them
 * breaks a test instead of agreeing with it.
 */

/** What each flaw does to a draft that meets every rule. */
const FLAWS = {
  none: (draft) => draft,
  'steps numbered from 0': (draft) => ({
    ...draft,
    steps: draft.steps.map((step) => ({ ...step, id: step.id - 1 })),
  }),
  'quantity as text': (draft) => ({
    ...draft,
    ingredients: draft.ingredients.map((ingredient, i) => (i === 0
      ? { ...ingredient, quantity: { ...ingredient.quantity, value: String(ingredient.quantity.value) } }
      : ingredient)),
  }),
  'singular yield': (draft) => ({ ...draft, yield: { kind: 'loaf', value: 1 } }),
};

/**
 * A name no live recipe has: `Acc Draft 3F9A1C`. The prefix makes it easy to
 * spot, and the suffix keeps it from matching a file in the repo.
 */
const uniqueName = () => `Acc Draft ${randomBytes(3).toString('hex').toUpperCase()}`;

/** `named` is the recipeName (default: a unique name); `recipeId` defaults to a new UUID. */
const aDraft = ({ named = uniqueName(), recipeId = randomUUID(), flaw = 'none' }) => FLAWS[flaw]({
  recipeId,
  recipeName: named,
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
  keywords: ['potato', 'oven'],
  nutrition: {
    servingSize: { type: 'cup', value: 1 },
    calories: 225,
    fats: 9.4,
    carbohydrates: 32.6,
    sugars: 0,
    protein: 2.7,
  },
});

module.exports = {
  FLAWS,
  aDraft,
};
