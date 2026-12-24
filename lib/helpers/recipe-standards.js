/**
 * Checks a recipe against the rules in my-recipes' STANDARDS.md.
 *
 * Each problem names its `rule` after the STANDARDS.md heading it comes from,
 * so a reader can find the prose rule from the code and back. A rule that can
 * be checked exactly is an `error`. A rule that needs a guess (plurals, title
 * case, how a step is written) is a `warning`. The rule "refer only to
 * ingredients in the list" cannot be checked, so it is not here.
 */

const { readMarkers } = require('./step-amounts');

const ERROR = 'error';
const WARNING = 'warning';

const TOP_LEVEL_KEYS = ['recipeId', 'recipeName', 'source', 'prep', 'cook', 'yield', 'ingredients',
  'steps', 'keywords', 'nutrition'];
/** Keys a recipe may leave out. */
const OPTIONAL_KEYS = ['source'];
const SOURCE_KEYS = ['name', 'url'];
const NUTRITION_KEYS = ['servingSize', 'calories', 'fats', 'carbohydrates', 'sugars', 'protein'];
const TIME_KINDS = ['minutes', 'hours'];

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** Kinds that are correct without a final "s". */
const KINDS_WITHOUT_S = ['', 'large', 'medium', 'small'];

/** Abbreviations that STANDARDS.md says to write in full. */
const ABBREVIATIONS = {
  tsp: 'teaspoons',
  tsps: 'teaspoons',
  tbsp: 'tablespoons',
  tbsps: 'tablespoons',
  tbs: 'tablespoons',
  c: 'cups',
  pt: 'pints',
  qt: 'quarts',
  gal: 'gallons',
  oz: 'ounces',
  'fl oz': 'fluid ounces',
  lb: 'pounds',
  lbs: 'pounds',
  g: 'grams',
};

/** Words that stay lowercase in a title, except as the first word. */
const SMALL_WORDS = ['a', 'an', 'and', 'as', 'at', 'for', 'in', 'of', 'on', 'or', 'the', 'to', 'with'];

const MIN_KEYWORDS = 2;
const MAX_KEYWORDS = 5;

const isPlainObject = value => typeof value === 'object' && value !== null && !Array.isArray(value);
const isNumber = value => typeof value === 'number' && Number.isFinite(value);
const isText = value => typeof value === 'string' && value.trim().length > 0;

const decimalPlaces = (value) => {
  const [, decimals = ''] = String(value).split('.');
  return decimals.length;
};

/** A title-case word starts with a capital letter or a digit. */
const isTitleCase = text => text.trim().split(/\s+/).every((word, i) => (
  (i > 0 && SMALL_WORDS.includes(word)) || !/^[a-z]/.test(word)));

/** `Crispy Oven Fries` -> `crispy-oven-fries.json`: the file name the standards ask for. */
const fileNameFor = recipeName => `${recipeName.trim().toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '')}.json`;

const createChecker = () => {
  const problems = [];

  const add = (severity, rule, path, message) => problems.push({ path, rule, message, severity });

  return {
    problems,
    error: (rule, path, message) => add(ERROR, rule, path, message),
    warning: (rule, path, message) => add(WARNING, rule, path, message),
  };
};

const checkTopLevelKeys = (check, recipe) => {
  const keys = Object.keys(recipe);

  const required = TOP_LEVEL_KEYS.filter(key => !OPTIONAL_KEYS.includes(key));
  required.filter(key => !keys.includes(key)).forEach((key) => {
    check.error('top-level-keys', key, `Add the key "${key}".`);
  });
  keys.filter(key => !TOP_LEVEL_KEYS.includes(key)).forEach((key) => {
    check.error('top-level-keys', key, `Remove the key "${key}". The standards do not use it.`);
  });

  const known = keys.filter(key => TOP_LEVEL_KEYS.includes(key));
  const expected = TOP_LEVEL_KEYS.filter(key => known.includes(key));
  if (known.join() !== expected.join()) {
    check.error('top-level-keys', '', `Put the keys in this order: ${TOP_LEVEL_KEYS.join(', ')}.`);
  }
};

/** A recipe's permanent id, as the standards ask for it: a v4 UUID in lowercase. */
const isRecipeId = value => typeof value === 'string' && UUID_V4.test(value);

const checkRecipeId = (check, recipe, existing, fileName) => {
  const { recipeId } = recipe;

  if (!isRecipeId(recipeId)) {
    check.error('recipeId', 'recipeId', 'Use a version 4 UUID in lowercase.');
    return;
  }

  const other = existing.find(entry => entry.recipeId === recipeId && entry.filename !== fileName);
  if (other) {
    check.error('recipeId', 'recipeId', `The recipe in ${other.filename} uses this id. `
    + `To edit that recipe, load ${other.filename}. Otherwise, use a new UUID.`);
  }
};

const checkFileName = (check, recipe, existing, fileName) => {
  if (fileName === undefined) {
    return;
  }
  if (isText(recipe.recipeName) && fileName !== fileNameFor(recipe.recipeName)) {
    check.warning('file-name', 'recipeName', `The file is ${fileName}, but the name gives `
    + `${fileNameFor(recipe.recipeName)}. Make the name and the file name match.`);
  }
  if (existing.some(entry => entry.filename === fileName)) {
    check.warning('file-name', 'recipeName', `${fileName} exists. This recipe replaces it. `
    + 'The service reads the recipes once a day, so a recipe added today may not show here.');
  }
};

const checkRecipeName = (check, recipe) => {
  const { recipeName } = recipe;

  if (!isText(recipeName)) {
    check.error('recipeName', 'recipeName', 'Give the recipe a name.');
    return;
  }
  if (!isTitleCase(recipeName)) {
    check.warning('recipeName', 'recipeName', 'Write the name in title case, e.g. "Caramelized Sweet Potatoes".');
  }
};

/** Only a web address: the app shows it as a link. */
const isWebAddress = (value) => {
  if (!isText(value) || value !== value.trim()) {
    return false;
  }
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
};

const checkSource = (check, recipe) => {
  const { source } = recipe;

  if (source === undefined) {
    return;
  }
  if (!isPlainObject(source)) {
    check.error('source', 'source', 'Give the source as { "name", "url" }, or leave it out.');
    return;
  }

  Object.keys(source).filter(key => !SOURCE_KEYS.includes(key)).forEach((key) => {
    check.error('source', `source.${key}`, `Remove the key "${key}". The standards do not use it.`);
  });
  if (!isText(source.name)) {
    check.error('source', 'source.name', 'Give the source a name, e.g. "Good Eats".');
  }
  if (source.url !== undefined && !isWebAddress(source.url)) {
    check.error('source', 'source.url', 'Use a web address that starts with http:// or https://, or leave it out.');
  }
};

const checkTime = (check, recipe, key) => {
  const time = recipe[key];

  if (!isPlainObject(time)) {
    check.error('prep-and-cook', key, `Give "${key}" as { "kind", "value" }.`);
    return;
  }
  if (!TIME_KINDS.includes(time.kind)) {
    check.error('prep-and-cook', `${key}.kind`, 'Use "minutes" or "hours".');
  }
  if (!isNumber(time.value) || time.value < 0) {
    check.error('prep-and-cook', `${key}.value`, 'Use a number of 0 or more.');
  }
};

const checkPlural = (check, rule, path, kind) => {
  if (!KINDS_WITHOUT_S.includes(kind) && !kind.endsWith('s')) {
    check.warning(rule, path, `"${kind}" may be singular. Use the plural, whatever the value.`);
  }
};

const checkYield = (check, recipe) => {
  const recipeYield = recipe.yield;

  if (!isPlainObject(recipeYield)) {
    check.error('yield', 'yield', 'Give "yield" as { "kind", "value" }.');
    return;
  }
  if (!isText(recipeYield.kind)) {
    check.error('yield', 'yield.kind', 'Give a plural noun, e.g. "servings".');
  } else if (recipeYield.kind !== recipeYield.kind.trim().toLowerCase()) {
    check.error('yield', 'yield.kind', 'Write the kind in lowercase, with no spaces at the ends.');
  } else {
    checkPlural(check, 'yield', 'yield.kind', recipeYield.kind);
  }
  if (!isNumber(recipeYield.value) || recipeYield.value <= 0) {
    check.error('yield', 'yield.value', 'Use a number more than 0.');
  }
};

const checkQuantityKind = (check, path, kind, rule = 'ingredients.quantity.kind') => {
  if (typeof kind !== 'string') {
    check.error(rule, path, 'Give the kind as text. Use "" for a plain count.');
    return;
  }
  if (kind !== kind.trim().toLowerCase()) {
    check.error(rule, path, 'Write the kind in lowercase, with no spaces at the ends.');
    return;
  }
  if (ABBREVIATIONS[kind]) {
    check.error(rule, path, `Write "${ABBREVIATIONS[kind]}", not "${kind}".`);
    return;
  }
  checkPlural(check, rule, path, kind);
};

const checkIngredient = (check, ingredient, i) => {
  const path = `ingredients[${i}]`;

  if (!isPlainObject(ingredient)) {
    check.error('ingredients', path, 'Give the ingredient as { "name", "quantity", "notes" }.');
    return;
  }

  if (!isText(ingredient.name)) {
    check.error('ingredients.name', `${path}.name`, 'Give the ingredient a name.');
  } else if (!isTitleCase(ingredient.name)) {
    check.warning('ingredients.name', `${path}.name`, 'Write the name in title case, e.g. "Ground Black Pepper".');
  }

  const { quantity } = ingredient;
  if (!isPlainObject(quantity)) {
    check.error('ingredients', `${path}.quantity`, 'Give the quantity as { "kind", "value" }.');
  } else {
    checkQuantityKind(check, `${path}.quantity.kind`, quantity.kind);

    // 0 is allowed: the recipes use it for an amount "to taste" or for an optional garnish
    if (!isNumber(quantity.value) || quantity.value < 0) {
      check.error('ingredients.quantity.value', `${path}.quantity.value`, 'Use a number of 0 or more, e.g. 0.5, not text.');
    } else if (decimalPlaces(quantity.value) > 2) {
      check.warning('ingredients.quantity.value', `${path}.quantity.value`,
        'Use two decimal places at most. Write thirds as 0.33 or 0.67.');
    }
  }

  if (typeof ingredient.notes !== 'string') {
    check.error('ingredients.notes', `${path}.notes`, 'Give the notes as text. Use "" when there is nothing to say.');
  } else if (ingredient.notes !== ingredient.notes.toLowerCase()) {
    check.warning('ingredients.notes', `${path}.notes`, 'Write the notes in lowercase, e.g. "diced".');
  }
};

const checkIngredients = (check, recipe) => {
  if (!Array.isArray(recipe.ingredients) || recipe.ingredients.length === 0) {
    check.error('ingredients', 'ingredients', 'Add one ingredient or more.');
    return;
  }
  recipe.ingredients.forEach((ingredient, i) => checkIngredient(check, ingredient, i));
};

const checkStepText = (check, path, text) => {
  const { amounts, malformed } = readMarkers(text);

  malformed.forEach((marker) => {
    check.error('steps', path, `"${marker}" is not an amount. Write a number more than 0, then the unit, e.g. {{0.5 cups}} or {{4}}.`);
  });
  amounts.forEach(({ kind }) => checkQuantityKind(check, path, kind, 'steps'));

  if (!/[.!?]$/.test(text.trim())) {
    check.warning('steps', path, 'End the step with a full stop.');
  }
  if (/\d+\s*(?:degrees\s*F\b|°\s+F\b|F\b)/.test(text.replace(/\d+°F/g, ''))) {
    check.warning('steps', path, 'Write temperatures like 400°F.');
  }

  const range = /(\d+)\s*(?:-|–|to)\s*(\d+)\s*(?:minutes|hours|seconds)/.exec(text);
  if (range) {
    const [whole, low, high] = range;
    if (!/^\d+-\d+ /.test(whole)) {
      check.warning('steps', path, 'Write times and ranges like 15-20 minutes.');
    } else if (Number(low) > Number(high)) {
      check.warning('steps', path, 'Put the lowest time first, e.g. 15-20 minutes.');
    }
  }
};

const checkSteps = (check, recipe) => {
  if (!Array.isArray(recipe.steps) || recipe.steps.length === 0) {
    check.error('steps', 'steps', 'Add one step or more.');
    return;
  }

  let numberingReported = false;

  recipe.steps.forEach((step, i) => {
    const path = `steps[${i}]`;

    if (!isPlainObject(step)) {
      check.error('steps', path, 'Give the step as { "id", "text" }.');
      return;
    }
    // Once is enough: a list numbered from 0 is wrong at every step
    if (step.id !== i + 1 && !numberingReported) {
      numberingReported = true;
      check.error('steps', `${path}.id`, `Number the steps from 1 with no gaps. This step is ${i + 1}.`);
    }
    if (!isText(step.text)) {
      check.error('steps', `${path}.text`, 'Give the step some text.');
    } else {
      checkStepText(check, `${path}.text`, step.text);
    }
  });
};

const checkKeywords = (check, recipe) => {
  const { keywords } = recipe;

  if (!Array.isArray(keywords) || !keywords.every(isText)) {
    check.error('keywords', 'keywords', 'Give the keywords as a list of words or short phrases.');
    return;
  }
  if (keywords.length < MIN_KEYWORDS || keywords.length > MAX_KEYWORDS) {
    check.warning('keywords', 'keywords', `Use ${MIN_KEYWORDS} to ${MAX_KEYWORDS} keywords. This recipe has ${keywords.length}.`);
  }
  keywords.forEach((keyword, i) => {
    if (keyword !== keyword.toLowerCase()) {
      check.warning('keywords', `keywords[${i}]`, `Write "${keyword}" in lowercase.`);
    }
  });
};

const checkServingSize = (check, servingSize) => {
  if (!isPlainObject(servingSize)) {
    check.error('nutrition', 'nutrition.servingSize', 'Give the serving size as { "type", "value" }.');
    return;
  }

  const { type, value } = servingSize;
  if (!isText(type)) {
    check.error('nutrition', 'nutrition.servingSize.type', 'Give a serving size type, e.g. "cup".');
  } else if (type !== type.trim().toLowerCase()) {
    check.error('nutrition', 'nutrition.servingSize.type', 'Write the type in lowercase, with no spaces at the ends.');
  } else if (type.endsWith('s') && !type.endsWith('ss')) {
    check.warning('nutrition', 'nutrition.servingSize.type', `"${type}" may be plural. Use the singular, e.g. "cup".`);
  }
  if (!isNumber(value) || value <= 0) {
    check.error('nutrition', 'nutrition.servingSize.value', 'Use a number more than 0, e.g. 0.75.');
  }
};

const checkNutrition = (check, recipe) => {
  const { nutrition } = recipe;

  if (!isPlainObject(nutrition)) {
    check.error('nutrition', 'nutrition', 'Add a nutrition block with all six keys.');
    return;
  }

  Object.keys(nutrition).filter(key => !NUTRITION_KEYS.includes(key)).forEach((key) => {
    check.error('nutrition', `nutrition.${key}`, `Remove the key "${key}". The standards do not use it.`);
  });

  checkServingSize(check, nutrition.servingSize);
  NUTRITION_KEYS.filter(key => key !== 'servingSize').forEach((key) => {
    if (!isNumber(nutrition[key]) || nutrition[key] < 0) {
      check.error('nutrition', `nutrition.${key}`, `Give "${key}" as a number of 0 or more.`);
    }
  });
};

/**
 * The problems with `recipe`, errors first. `existing` is `{ filename, recipeId }`
 * for each recipe the service holds, to find a reused id or file name.
 * `filename` is the file the recipe is saved as, when it was loaded from one.
 * Without it, the file is the one the recipe's name gives.
 */
const checkRecipe = (recipe, existing = [], filename = undefined) => {
  const check = createChecker();
  const derived = isText(recipe.recipeName) ? fileNameFor(recipe.recipeName) : undefined;
  const fileName = filename ?? derived;

  checkTopLevelKeys(check, recipe);
  checkRecipeId(check, recipe, existing, fileName);
  checkRecipeName(check, recipe);
  checkFileName(check, recipe, existing, fileName);
  checkSource(check, recipe);
  checkTime(check, recipe, 'prep');
  checkTime(check, recipe, 'cook');
  checkYield(check, recipe);
  checkIngredients(check, recipe);
  checkSteps(check, recipe);
  checkKeywords(check, recipe);
  checkNutrition(check, recipe);

  return [
    ...check.problems.filter(problem => problem.severity === ERROR),
    ...check.problems.filter(problem => problem.severity === WARNING),
  ];
};

module.exports = {
  checkRecipe,
  fileNameFor,
  isRecipeId,
};
