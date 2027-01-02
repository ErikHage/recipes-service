const { group, optional, required } = require('@feral-auth/ts-simple-dsl');

/**
 * Parameter declarations shared across the DSL modules, so every module asks
 * the same question with the same word.
 */

/** The name a spec gives a recipe, to refer to it in a later step. */
const alias = () => required();

/** What a step should do, e.g. `expect: succeeds | is rejected`. A typo fails at parse time. */
const outcome = (...values) => required().allowedValues(...values);

/**
 * An amount as a recipe file writes it: `amount: 2` is the number 2,
 * `amount: "2"` (quoted) the string "2", and `amount:` the blank string.
 */
const amount = () => required().as((raw) => {
  if (raw === '') {
    return '';
  }

  const quoted = /^"(.*)"$/.exec(raw);
  if (quoted) {
    return quoted[1];
  }

  const number = Number(raw);
  if (!Number.isFinite(number)) {
    throw new Error(`"${raw}" is not a number -- quote it to give a string`);
  }

  return number;
});

/**
 * Ingredients, one block each: `ingredient: butter`, `amount: 2`,
 * `unit: tablespoons`. `unit:` may be blank, as in the recipe files.
 */
const ingredients = () => group({
  ingredient: required(),
  amount: amount(),
  unit: required(),
}).identifiedBy('ingredient');

/** The same, as a recipe file has them: each can also have `notes`. */
const ingredientsWithNotes = () => group({
  ingredient: required(),
  amount: amount(),
  unit: required(),
  notes: optional(),
}).identifiedBy('ingredient');

module.exports = {
  alias,
  outcome,
  amount,
  ingredients,
  ingredientsWithNotes,
};
