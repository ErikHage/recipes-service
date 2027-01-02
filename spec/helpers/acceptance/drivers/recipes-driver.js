const {
  expectContentType,
  expectHeader,
  expectNonEmptyList,
  expectObjectBody,
  expectStatus,
  expectThat,
} = require('./assertions');
const { status } = require('../support/status-codes');

/**
 * GET /recipes, GET /recipes/:recipeId and POST /recipes/validate.
 *
 * Every status code, header and field name the suite knows about these
 * endpoints lives here. Methods take plain values -- a recipe summary as the
 * list returned it, an id, an origin -- and either assert or return data.
 *
 * The recipes are live data from the GitHub repo, so nothing here expects a
 * particular recipe. The checks are about shape and the rules the service
 * promises: see the README's API section.
 */

const SUMMARY_FIELDS = ['recipeId', 'filename', 'recipeName', 'filterMatchString'];
const SUMMARY_LISTS = ['keywords', 'ingredientNames', 'optionalIngredientNames'];
const NUTRITION_FIELDS = ['calories', 'fats', 'carbohydrates', 'sugars', 'protein'];

/** A lowercase v4 UUID -- the id my-recipes' STANDARDS.md asks each file to have. */
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const isNonEmptyString = (value) => typeof value === 'string' && value.length > 0;
const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isNumberOrNull = (value) => value === null || typeof value === 'number';

/** The name + keywords, joined with `.` and lowercased -- the rule the README states. */
const expectedFilterMatchString = (recipe) => [
  recipe.recipeName.split(' ').join('.'),
  ...(recipe.keywords || []),
].join('.').toLowerCase();

/** Each ingredient's name once, in the recipe's order -- the rule the README states. */
const expectedIngredientNames = (recipe) => recipe.ingredients
  .map(({ name }) => name)
  .filter((name, i, names) => names.indexOf(name) === i);

/** Returns what is wrong with a summary entry, in words; empty when nothing is. */
const summaryProblems = (entry) => [
  ...SUMMARY_FIELDS
    .filter((field) => !isNonEmptyString(entry[field]))
    .map((field) => `${field} is not a non-empty string`),
  ...SUMMARY_LISTS
    .filter((field) => !(Array.isArray(entry[field]) && entry[field].every(isNonEmptyString)))
    .map((field) => `${field} is not an array of non-empty strings`),
];

/** Returns what is wrong with a full recipe, in words; empty when nothing is. */
const recipeProblems = (recipe) => {
  const problems = [];
  const problem = (text) => problems.push(text);

  if (!isNonEmptyString(recipe.recipeName)) problem('recipeName is not a non-empty string');

  ['prep', 'cook', 'yield'].forEach((field) => {
    const measure = recipe[field];
    if (!isObject(measure)) {
      problem(`${field} is not an object`);
      return;
    }
    if (typeof measure.kind !== 'string') problem(`${field}.kind is not a string`);
    if (typeof measure.value !== 'number') problem(`${field}.value is not a number`);
  });

  if (!Array.isArray(recipe.ingredients)) {
    problem('ingredients is not an array');
  } else {
    recipe.ingredients.forEach((ingredient, i) => {
      const at = `ingredients[${i}]`;
      if (!isObject(ingredient.quantity)) {
        problem(`${at}.quantity is not an object`);
      } else {
        if (typeof ingredient.quantity.kind !== 'string') problem(`${at}.quantity.kind is not a string`);
        // some recipes write quantities like "1/2", so a string is as valid as a number
        if (!['number', 'string'].includes(typeof ingredient.quantity.value)) {
          problem(`${at}.quantity.value is neither a number nor a string`);
        }
      }
      if (!isNonEmptyString(ingredient.name)) problem(`${at}.name is not a non-empty string`);
      if (ingredient.notes !== undefined && ingredient.notes !== null && typeof ingredient.notes !== 'string') {
        problem(`${at}.notes is not a string`);
      }
    });
  }

  if (!Array.isArray(recipe.steps)) {
    problem('steps is not an array');
  } else {
    recipe.steps.forEach((step, i) => {
      if (typeof step.id !== 'number') problem(`steps[${i}].id is not a number`);
      if (typeof step.text !== 'string') problem(`steps[${i}].text is not a string`);
      else if (/\{\{|\}\}/.test(step.text)) problem(`steps[${i}].text shows an amount marker: ${step.text}`);
    });
  }

  if (recipe.keywords !== undefined
    && !(Array.isArray(recipe.keywords) && recipe.keywords.every((k) => typeof k === 'string'))) {
    problem('keywords is not an array of strings');
  }

  // left out when the recipe has none
  if (recipe.source !== undefined) {
    if (!isObject(recipe.source)) {
      problem('source is not an object');
    } else {
      if (!isNonEmptyString(recipe.source.name)) problem('source.name is not a non-empty string');
      if (recipe.source.url !== undefined && !/^https?:\/\//.test(recipe.source.url)) {
        problem('source.url is not a web address');
      }
    }
  }

  if (!isObject(recipe.nutrition)) {
    problem('nutrition is not an object ({} when the recipe has none)');
  } else {
    Object.keys(recipe.nutrition)
      .filter((field) => field !== 'servingSize' && !NUTRITION_FIELDS.includes(field))
      .forEach((field) => problem(`nutrition.${field} is not a known nutrition field`));
    NUTRITION_FIELDS
      .filter((field) => recipe.nutrition[field] !== undefined && !isNumberOrNull(recipe.nutrition[field]))
      .forEach((field) => problem(`nutrition.${field} is neither a number nor null`));

    // the service fills in { type: '', value: null } when the file gives no serving size
    const { servingSize } = recipe.nutrition;
    if (Object.keys(recipe.nutrition).length > 0) {
      if (!isObject(servingSize)) {
        problem('nutrition.servingSize is not an object');
      } else {
        if (typeof servingSize.type !== 'string') problem('nutrition.servingSize.type is not a string');
        if (!isNumberOrNull(servingSize.value)) problem('nutrition.servingSize.value is neither a number nor null');
      }
    }
  }

  return problems;
};

/** The units an amount may be converted to when it is scaled -- the rule the README states. */
const CONVERSION_TARGETS = ['tablespoons', 'cups', 'pounds'];

/** Scaling reads 0.33 as a third, so a scaled value may be off by this much per unit of scale. */
const SNAP_TOLERANCE = 0.02;
const ROUNDING_TOLERANCE = 0.01;

/**
 * The amount in a saved value, or null when the README says it is not scaled.
 * A number, a numeric string, or a fraction string, as the README states it:
 * `"1/2"` (no spaces around the slash, denominator not 0) or `"1 1/2"` (a
 * whole number, spaces, then a fraction less than 1, numerator not 0).
 * Restated here, not imported, so a change to the rule breaks a test.
 */
const numberIn = (value) => {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string' || value.trim() === '') return null;

  const text = value.trim();
  const simple = /^(\d+)\/(\d+)$/.exec(text);
  if (simple) {
    const [numerator, denominator] = [Number(simple[1]), Number(simple[2])];
    return denominator === 0 ? null : numerator / denominator;
  }
  const mixed = /^(\d+) +(\d+)\/(\d+)$/.exec(text);
  if (mixed) {
    const [whole, numerator, denominator] = [Number(mixed[1]), Number(mixed[2]), Number(mixed[3])];
    return numerator === 0 || numerator >= denominator ? null : whole + numerator / denominator;
  }
  if (text.includes('/')) return null;

  return Number.isFinite(Number(text)) ? Number(text) : null;
};

const isAbout = (actual, expected, scale) => Math.abs(actual - expected)
  <= SNAP_TOLERANCE * scale + ROUNDING_TOLERANCE;

/**
 * Returns what is wrong with `scaled` as `saved` multiplied by `scale`, in
 * words; empty when nothing is. Live data, so this checks the promises rather
 * than exact amounts: only the yield, the quantities and the amounts in the
 * steps change (a step's wording is not compared, since a reader cannot tell
 * which of its numbers scale), each value is multiplied, and a kind changes only to a unit amounts are converted to.
 */
const scaledProblems = (saved, scaled, scale) => {
  const problems = recipeProblems(scaled);
  const problem = (text) => problems.push(text);
  const without = (recipe) => JSON.stringify({
    ...recipe,
    yield: { kind: recipe.yield && recipe.yield.kind },
    ingredients: (recipe.ingredients || []).map(({ quantity, ...rest }) => rest),
    steps: (recipe.steps || []).map(({ text, ...rest }) => rest),
  });

  if (problems.length > 0) {
    return problems;
  }

  if (without(scaled) !== without(saved)) {
    problem('something other than the yield value, the ingredient quantities and the step texts changed');
  }

  const savedYield = numberIn(saved.yield.value);
  if (savedYield !== null && !isAbout(scaled.yield.value, savedYield * scale, scale)) {
    problem(`yield.value is ${scaled.yield.value}, expected about ${savedYield} x ${scale}`);
  }

  scaled.ingredients.forEach((ingredient, i) => {
    const at = `ingredients[${i}] (${ingredient.name})`;
    const before = saved.ingredients[i] && saved.ingredients[i].quantity;
    const savedValue = before ? numberIn(before.value) : null;
    const { kind, value } = ingredient.quantity;

    if (savedValue === null) {
      if (value !== before.value) problem(`${at}: value ${JSON.stringify(before.value)} should not change, but is ${JSON.stringify(value)}`);
      if (kind !== before.kind) problem(`${at}: kind "${before.kind}" should not change, but is "${kind}"`);
      return;
    }

    if (typeof value !== 'number') {
      problem(`${at}: value is ${JSON.stringify(value)}, not a number`);
    } else if (kind === before.kind && !isAbout(value, savedValue * scale, scale)) {
      problem(`${at}: value is ${value} ${kind}, expected about ${savedValue} x ${scale}`);
    }
    if (kind !== before.kind && !CONVERSION_TARGETS.includes(kind)) {
      problem(`${at}: kind changed from "${before.kind}" to "${kind}", which is not a unit amounts convert to`);
    }
  });

  return problems;
};

const listProblems = (entries, problemsOf) => entries
  .map((entry, i) => ({ i, problems: problemsOf(entry) }))
  .filter(({ problems }) => problems.length > 0)
  .map(({ i, problems }) => `[${i}] ${entries[i].filename || entries[i].recipeId}: ${problems.join(', ')}`);

const createRecipesDriver = (client) => {
  const listRecipes = async (what) => {
    const response = await client.get('/recipes');

    expectStatus(response, status.OK, what);

    return { response, entries: expectNonEmptyList(response, what) };
  };

  const getRecipe = async (recipeId, what, scale) => {
    const query = scale === undefined ? '' : `?scale=${encodeURIComponent(scale)}`;
    const response = await client.get(`/recipes/${encodeURIComponent(recipeId)}${query}`);

    expectStatus(response, status.OK, what);

    return { response, recipe: expectObjectBody(response, what) };
  };

  return {
    /** At scale 1 the recipe comes back exactly as it does with no scale. */
    async getAtScaleOneReturnsRecipeAsSaved(summary) {
      const what = `fetching recipe "${summary.recipeName}" (${summary.recipeId}) at scale 1`;
      const { recipe: saved } = await getRecipe(summary.recipeId, `${what}: without a scale`);
      const { response, recipe } = await getRecipe(summary.recipeId, what, '1');

      expectThat(
        JSON.stringify(recipe) === JSON.stringify(saved),
        `the same body as without a scale: ${JSON.stringify(saved)}`,
        response,
        what,
      );
    },

    /** At `scale`, the recipe is the saved one with its yield and quantities multiplied. */
    async getScaledReturnsScaledRecipe(summary, scale) {
      const what = `fetching recipe "${summary.recipeName}" (${summary.recipeId}) at scale ${scale}`;
      const { recipe: saved } = await getRecipe(summary.recipeId, `${what}: without a scale`);
      const { response, recipe } = await getRecipe(summary.recipeId, what, String(scale));
      const problems = scaledProblems(saved, recipe, scale);

      expectThat(
        problems.length === 0,
        `the saved recipe, scaled; problems:\n    ${problems.join('\n    ')}`,
        response,
        what,
      );
    },

    /** Fetches every listed recipe at `scale`; each must be scaled, as getScaledReturnsScaledRecipe checks. */
    async everyListedRecipeScales(scale) {
      const what = `fetching every listed recipe at scale ${scale}`;
      const { response, entries } = await listRecipes(what);
      const problems = [];

      for (const summary of entries) {
        const label = `${summary.filename} (${summary.recipeId})`;
        const saved = await client.get(`/recipes/${encodeURIComponent(summary.recipeId)}`);
        const scaled = await client.get(`/recipes/${encodeURIComponent(summary.recipeId)}?scale=${scale}`);

        if (saved.status !== status.OK || scaled.status !== status.OK) {
          problems.push(`${label}: status ${saved.status} without a scale, ${scaled.status} at scale ${scale}`);
        } else {
          const found = scaledProblems(saved.body || {}, scaled.body || {}, scale);
          if (found.length > 0) problems.push(`${label}: ${found.join(', ')}`);
        }
      }

      expectThat(
        problems.length === 0,
        `all ${entries.length} recipes scaled; problems:\n    ${problems.join('\n    ')}`,
        response,
        what,
      );
    },

    /** Replies 400 with a JSON error body whose first entry names VALIDATION_ERROR. */
    async getWithScaleIsRejectedAsBadRequest(summary, scale) {
      const what = `fetching recipe "${summary.recipeName}" (${summary.recipeId}) at scale "${scale}"`;
      const response = await client.get(`/recipes/${encodeURIComponent(summary.recipeId)}?scale=${encodeURIComponent(scale)}`);

      expectStatus(response, status.BAD_REQUEST, what);
      expectContentType(response, 'application/json', what);

      const { errors } = expectObjectBody(response, what);
      const [error] = Array.isArray(errors) ? errors : [];

      expectThat(
        error !== undefined && error.code === 'VALIDATION_ERROR' && error.status === status.BAD_REQUEST,
        `an errors list whose first entry has code VALIDATION_ERROR and status ${status.BAD_REQUEST}`,
        response,
        what,
      );
    },

    /**
     * Returns the summary entry for the recipe called `named`, or the first
     * one listed when `named` is undefined. Asserts it is there.
     */
    async findListed(named) {
      const what = named === undefined ? 'picking a listed recipe' : `picking the listed recipe "${named}"`;
      const { response, entries } = await listRecipes(what);
      const match = named === undefined
        ? entries[0]
        : entries.find((entry) => entry.recipeName === named);

      expectThat(match !== undefined, `a listed recipe named "${named}"`, response, what);

      return match;
    },

    async listReturnsSummaries() {
      const what = 'listing recipes, every entry a summary';
      const { response, entries } = await listRecipes(what);
      const problems = listProblems(entries, summaryProblems);

      expectThat(
        problems.length === 0,
        `every entry to have ${[...SUMMARY_FIELDS, ...SUMMARY_LISTS].join(', ')}; problems:\n    ${problems.join('\n    ')}`,
        response,
        what,
      );
    },

    async listHasUniqueIds() {
      const what = 'listing recipes, each id once';
      const { response, entries } = await listRecipes(what);
      const ids = entries.map((entry) => entry.recipeId);
      const repeated = ids.filter((id, i) => ids.indexOf(id) !== i);

      expectThat(repeated.length === 0, `no repeated recipeId, but saw ${repeated.join(', ')}`, response, what);
    },

    async listIdsAreUuids() {
      const what = 'listing recipes, each id the UUID in its file';
      const { response, entries } = await listRecipes(what);
      const offenders = entries
        .filter((entry) => !UUID_V4.test(entry.recipeId))
        .map((entry) => `${entry.filename}: ${entry.recipeId}`);

      expectThat(offenders.length === 0, `lowercase v4 UUIDs, but saw ${offenders.join(', ')}`, response, what);
    },

    async listSearchStringsAreLowercase() {
      const what = 'listing recipes, search strings lowercase';
      const { response, entries } = await listRecipes(what);
      const offenders = entries
        .filter((entry) => entry.filterMatchString !== entry.filterMatchString.toLowerCase())
        .map((entry) => entry.filterMatchString);

      expectThat(offenders.length === 0, `lowercase filterMatchStrings, but saw ${offenders.join(', ')}`, response, what);
    },

    async listAllowsAnyOrigin(origin) {
      const what = `listing recipes from origin ${origin}`;
      const response = await client.withHeaders({ origin }).get('/recipes');

      expectStatus(response, status.OK, what);
      expectHeader(response, 'access-control-allow-origin', '*', what);
    },

    async getReturnsFullRecipe(summary) {
      const what = `fetching recipe "${summary.recipeName}" (${summary.recipeId})`;
      const { response, recipe } = await getRecipe(summary.recipeId, what);
      const problems = recipeProblems(recipe);

      expectThat(recipe.recipeId === summary.recipeId, `recipeId ${summary.recipeId}`, response, what);
      expectThat(
        problems.length === 0,
        `a well-formed recipe; problems:\n    ${problems.join('\n    ')}`,
        response,
        what,
      );
    },

    /** Fetches every listed recipe; each must come back in full, as getReturnsFullRecipe checks. */
    async everyListedRecipeComesBackInFull() {
      const what = 'fetching every listed recipe';
      const { response, entries } = await listRecipes(what);
      const problems = [];

      // one at a time: the service answers from its cache, and this keeps failures in list order
      for (const summary of entries) {
        const detail = await client.get(`/recipes/${encodeURIComponent(summary.recipeId)}`);
        const label = `${summary.filename} (${summary.recipeId})`;

        if (detail.status !== status.OK) {
          problems.push(`${label}: status ${detail.status}`);
        } else {
          const found = recipeProblems(detail.body || {});
          if (detail.body && detail.body.recipeId !== summary.recipeId) found.push(`recipeId is ${detail.body.recipeId}`);
          if (found.length > 0) problems.push(`${label}: ${found.join(', ')}`);
        }
      }

      expectThat(
        problems.length === 0,
        `all ${entries.length} recipes well-formed; problems:\n    ${problems.join('\n    ')}`,
        response,
        what,
      );
    },

    /**
     * Each listed filterMatchString is built from the recipe's own name and
     * keywords -- not the name derived from its filename, which the list shows
     * as recipeName and which can differ.
     */
    async listSearchStringsMatchRecipes() {
      const what = 'the search string of every listed recipe';
      const { response, entries } = await listRecipes(what);
      const mismatches = [];

      for (const summary of entries) {
        const { recipe } = await getRecipe(summary.recipeId, `${what}: fetching ${summary.filename}`);
        const expected = expectedFilterMatchString(recipe);

        if (summary.filterMatchString !== expected) {
          mismatches.push(`${summary.filename}: expected "${expected}", listed "${summary.filterMatchString}"`);
        }
      }

      expectThat(
        mismatches.length === 0,
        `filterMatchStrings built from each recipe's name and keywords; mismatches:\n    ${mismatches.join('\n    ')}`,
        response,
        what,
      );
    },

    /** Fetches every listed recipe; its keywords and ingredient names are the ones listed. */
    async listKeywordsAndIngredientsMatchRecipes() {
      const what = 'the keywords and ingredient names of every listed recipe';
      const { response, entries } = await listRecipes(what);
      const mismatches = [];

      for (const summary of entries) {
        const { recipe } = await getRecipe(summary.recipeId, `${what}: fetching ${summary.filename}`);
        const names = expectedIngredientNames(recipe);
        const optionalNames = names.filter((name) => recipe.ingredients
          .filter((ingredient) => ingredient.name === name)
          .every(({ notes }) => (notes ?? '').toLowerCase().includes('optional')));
        const expected = JSON.stringify([recipe.keywords ?? [], names, optionalNames]);
        const listed = JSON.stringify([
          summary.keywords, summary.ingredientNames, summary.optionalIngredientNames,
        ]);

        if (listed !== expected) {
          mismatches.push(`${summary.filename}: expected ${expected}, listed ${listed}`);
        }
      }

      expectThat(
        mismatches.length === 0,
        `each recipe's own keywords and ingredient names; mismatches:\n    ${mismatches.join('\n    ')}`,
        response,
        what,
      );
    },

    /** Replies 404 with a JSON error body naming RECIPE_NOT_FOUND. */
    /**
     * POSTs `draft` to /recipes/validate. It replies 200 with `expected.valid`,
     * and problems that are exactly `expected.problems` (`<severity> <rule> <path>`
     * each, in order), each with a message.
     */
    async validateReports(draft, expected) {
      const what = `validating a draft named "${draft.recipeName}"`;
      const response = await client.post('/recipes/validate', draft);

      expectStatus(response, status.OK, what);
      expectContentType(response, 'application/json', what);

      const body = expectObjectBody(response, what);
      const problems = Array.isArray(body.problems) ? body.problems : [];

      expectThat(body.valid === expected.valid, `valid: ${expected.valid}`, response, what);
      expectThat(
        problems.every((problem) => typeof problem.message === 'string' && problem.message.length > 0),
        'a message on every problem',
        response,
        what,
      );
      expectThat(
        JSON.stringify(problems.map((problem) => `${problem.severity} ${problem.rule} ${problem.path}`))
          === JSON.stringify(expected.problems),
        `exactly these problems, in order: ${JSON.stringify(expected.problems)}`,
        response,
        what,
      );
    },

    /** POSTs `body` (JSON text) to /recipes/validate. It replies 400 with a JSON errors list. */
    async validateOfNonObjectIsRejectedAsBadRequest(body) {
      const what = `validating a body of ${body}`;
      const response = await client.post('/recipes/validate', body);

      expectStatus(response, status.BAD_REQUEST, what);
      expectContentType(response, 'application/json', what);

      const errors = expectObjectBody(response, what).errors;

      expectThat(
        Array.isArray(errors) && errors[0].status === status.BAD_REQUEST,
        `an errors list whose first entry has status ${status.BAD_REQUEST}`,
        response,
        what,
      );
    },

    async getOfUnknownIdIsNotFound(recipeId) {
      const what = `fetching unknown recipe "${recipeId}"`;
      const response = await client.get(`/recipes/${encodeURIComponent(recipeId)}`);

      expectStatus(response, status.NOT_FOUND, what);
      expectContentType(response, 'application/json', what);

      const { errors } = expectObjectBody(response, what);
      const [error] = Array.isArray(errors) ? errors : [];

      expectThat(
        error !== undefined && error.code === 'RECIPE_NOT_FOUND' && error.status === status.NOT_FOUND,
        `an errors list whose first entry has code RECIPE_NOT_FOUND and status ${status.NOT_FOUND}`,
        response,
        what,
      );
    },
  };
};

module.exports = {
  createRecipesDriver,
};
