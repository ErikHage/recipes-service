/**
 * Scales a recipe's ingredients and yield by a whole-number factor.
 *
 * Amounts are multiplied, then a measured unit moves up to a larger one when
 * the result is an amount a cook can measure there (4 tablespoons -> 0.25 cups).
 * Kinds this table does not know (`large`, `cloves`, `15 oz cans`, `""`) are
 * multiplied and keep their kind.
 */

const VOLUME = 'volume';
const WEIGHT = 'weight';

/**
 * Every unit the scaler recognises, keyed by its singular lowercase name.
 * `size` is in the dimension's smallest unit: teaspoons for volume, ounces for
 * weight. `target` is set only on the units an amount may be converted to:
 * the smallest amount allowed there, and the steps it must be a multiple of.
 * Nothing converts up to pints, quarts or gallons, or into fluid ounces.
 */
const UNITS = {
  teaspoon: { plural: 'teaspoons', dimension: VOLUME, size: 1 },
  tablespoon: {
    plural: 'tablespoons', dimension: VOLUME, size: 3, target: { min: 1, steps: [1 / 2] },
  },
  'fluid ounce': { plural: 'fluid ounces', dimension: VOLUME, size: 6 },
  cup: {
    plural: 'cups', dimension: VOLUME, size: 48, target: { min: 1 / 4, steps: [1 / 4, 1 / 3] },
  },
  pint: { plural: 'pints', dimension: VOLUME, size: 96 },
  quart: { plural: 'quarts', dimension: VOLUME, size: 192 },
  gallon: { plural: 'gallons', dimension: VOLUME, size: 768 },
  ounce: { plural: 'ounces', dimension: WEIGHT, size: 1 },
  pound: {
    plural: 'pounds', dimension: WEIGHT, size: 16, target: { min: 1, steps: [1 / 4] },
  },
};

/** Largest first, so the first one an amount fits is the one it moves to. */
const TARGETS = Object.values(UNITS)
  .filter((unit) => unit.target)
  .sort((a, b) => b.size - a.size);

/** Recipes write 1/3 as 0.33, so a value this close to an eighth or a third is taken as one. */
const SNAP_TOLERANCE = 0.02;
const FLOAT_TOLERANCE = 1e-6;

/** `Cups`, `cup` and `cups` are all the cup. */
const unitOf = (kind) => {
  if (typeof kind !== 'string') {
    return undefined;
  }

  const name = kind.trim().toLowerCase();

  return UNITS[name] || UNITS[name.replace(/s$/, '')];
};

/** A number, a numeric string, or null when the value cannot be scaled (`""`, `"to taste"`). */
const parseValue = (value) => {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  }
  return null;
};

const snap = (value) => {
  const nearest = [8, 3]
    .map((parts) => Math.round(value * parts) / parts)
    .sort((a, b) => Math.abs(a - value) - Math.abs(b - value))[0];

  return Math.abs(nearest - value) <= SNAP_TOLERANCE ? nearest : value;
};

const round = (value) => Math.round(value * 100) / 100;

const isMultipleOf = (amount, step) => {
  const ratio = amount / step;
  return Math.abs(ratio - Math.round(ratio)) < FLOAT_TOLERANCE;
};

const fits = (amount, { min, steps }) => amount >= min - FLOAT_TOLERANCE
  && steps.some((step) => isMultipleOf(amount, step));

/**
 * The scaled quantity: `{ kind, value }`. A unit converts only to a larger
 * one in its own dimension; when no larger one fits, the original kind stays.
 */
const scaleQuantity = (quantity, scale) => {
  const value = parseValue(quantity.value);

  if (value === null) {
    return { ...quantity };
  }

  const scaled = snap(value) * scale;
  const unit = unitOf(quantity.kind);

  if (unit) {
    const target = TARGETS.find((candidate) => candidate.dimension === unit.dimension
      && candidate.size > unit.size
      && fits((scaled * unit.size) / candidate.size, candidate.target));

    if (target) {
      return { ...quantity, kind: target.plural, value: round((scaled * unit.size) / target.size) };
    }
  }

  return { ...quantity, value: round(scaled) };
};

const scaleYield = (recipeYield, scale) => {
  const value = parseValue(recipeYield.value);

  return value === null
    ? { ...recipeYield }
    : { ...recipeYield, value: round(snap(value) * scale) };
};

/**
 * A copy of `recipe` with its ingredients and yield scaled; nothing else
 * changes. At scale 1 the recipe itself comes back, exactly as saved. The
 * recipe passed in is never modified.
 */
const scaleRecipe = (recipe, scale) => {
  if (scale === 1) {
    return recipe;
  }

  return {
    ...recipe,
    yield: scaleYield(recipe.yield, scale),
    ingredients: recipe.ingredients.map((ingredient) => ({
      ...ingredient,
      quantity: scaleQuantity(ingredient.quantity, scale),
    })),
  };
};

module.exports = {
  scaleRecipe,
};
