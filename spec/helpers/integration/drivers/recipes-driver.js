const {
  expectBodyToEqual,
  expectContentType,
  expectListBody,
  expectStatus,
  expectThat,
} = require('./assertions');
const { status } = require('../support/status-codes');

/**
 * GET /recipes, GET /recipes/:recipeId and POST /recipes/validate.
 *
 * Every status code, header and field name the suite knows about these
 * endpoints lives here. Methods take the recipe fixtures a spec declared --
 * `{ filename, content }` from support/github-mock.js -- and, unlike the
 * acceptance driver, can check the exact values the service should return for
 * them.
 *
 * The rules for deriving those values are re-stated here, not imported from
 * lib/, so a change to them breaks a test instead of agreeing with it.
 */

/** `tomato-soup.json` -> `Tomato Soup`: how the list names a recipe, from its filename. */
const nameFromFilename = (filename) => filename
  .split('.')[0]
  .split('-')
  .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
  .join(' ');

/** The recipe's own name + keywords, joined with `.` and lowercased. */
const filterMatchString = ({ recipeName, keywords = [] }) => [
  recipeName.split(' ').join('.'),
  ...keywords,
].join('.').toLowerCase();

const expectedSummary = (recipe) => ({
  recipeId: recipe.content.recipeId,
  filename: recipe.filename,
  recipeName: nameFromFilename(recipe.filename),
  filterMatchString: filterMatchString(recipe.content),
  keywords: recipe.content.keywords ?? [],
  ingredientNames: recipe.content.ingredients.map(({ name }) => name),
  optionalIngredientNames: recipe.content.ingredients
    .filter(({ notes = '' }) => notes.includes('optional'))
    .map(({ name }) => name),
});

/** A nutrition block with no serving size gets an empty one. */
const expectedNutrition = (nutrition) => ({
  servingSize: { type: '', value: null },
  ...nutrition,
});

/** The file's content, its id included, and `nutrition: {}` when the file has none. */
const expectedRecipe = (recipe) => ({
  ...recipe.content,
  nutrition: recipe.content.nutrition ? expectedNutrition(recipe.content.nutrition) : {},
});

/** Summaries in a fixed key order, so two lists compare by their text. */
const asText = (summary) => JSON.stringify({
  recipeId: summary.recipeId,
  filename: summary.filename,
  recipeName: summary.recipeName,
  filterMatchString: summary.filterMatchString,
  keywords: summary.keywords,
  ingredientNames: summary.ingredientNames,
  optionalIngredientNames: summary.optionalIngredientNames,
});

/** `/recipes/<id>`, with `?scale=` when a scale is given. */
const recipePath = (recipeId, scale) => `/recipes/${encodeURIComponent(recipeId)}${
  scale === undefined ? '' : `?scale=${encodeURIComponent(scale)}`}`;

const withScale = (what, scale) => (scale === undefined ? what : `${what} at scale "${scale}"`);

/**
 * The file's content as the service returns it, with the yield and each
 * ingredient's quantity replaced by the scaled values the spec gave.
 * Ingredients are matched by name; every one in the file needs a value.
 */
const expectedScaledRecipe = (recipe, scaled) => {
  const scaledByName = new Map(scaled.ingredients.map((entry) => [entry.ingredient, entry]));
  const unlisted = recipe.content.ingredients
    .map((ingredient) => ingredient.name)
    .filter((name) => !scaledByName.has(name));

  if (unlisted.length > 0 || scaledByName.size !== recipe.content.ingredients.length) {
    throw new Error(`give a scaled amount for each ingredient of ${recipe.filename}, and only those: `
      + `it has ${recipe.content.ingredients.map((ingredient) => ingredient.name).join(', ')}`);
  }

  return {
    ...expectedRecipe(recipe),
    yield: { ...recipe.content.yield, value: scaled.servings },
    ingredients: recipe.content.ingredients.map((ingredient) => {
      const { amount, unit } = scaledByName.get(ingredient.name);
      return { ...ingredient, quantity: { kind: unit, value: amount } };
    }),
  };
};

const createRecipesDriver = (client) => ({
  /** The list holds a summary of each of `recipes` and nothing else, in any order. */
  async listIsExactly(recipes) {
    const what = `listing recipes, expecting ${recipes.map((recipe) => recipe.filename).join(', ') || 'none'}`;
    const response = await client.get('/recipes');

    expectStatus(response, status.OK, what);

    const listed = expectListBody(response, what).map(asText);
    const expected = recipes.map(expectedSummary).map(asText);
    const missing = expected.filter((summary) => !listed.includes(summary));
    const unexpected = listed.filter((summary) => !expected.includes(summary));

    expectThat(
      missing.length === 0 && unexpected.length === 0,
      `exactly these summaries:\n    ${expected.join('\n    ')}\n  missing:\n    ${missing.join('\n    ')}\n  unexpected:\n    ${unexpected.join('\n    ')}`,
      response,
      what,
    );
  },

  /** Fetches `recipe` by id, at `scale` when given; it comes back as the file holds it. */
  async getReturnsRecipe(recipe, scale) {
    const what = withScale(`fetching recipe ${recipe.filename} (${recipe.content.recipeId})`, scale);
    const response = await client.get(recipePath(recipe.content.recipeId, scale));

    expectStatus(response, status.OK, what);
    expectBodyToEqual(response, expectedRecipe(recipe), what);
  },

  /**
   * Fetches `recipe` at `scale`; it comes back with `scaled.servings` as its
   * yield and the `scaled.ingredients` amounts and units, and otherwise as
   * the file holds it.
   */
  async getScaledReturnsRecipe(recipe, scale, scaled) {
    const what = withScale(`fetching recipe ${recipe.filename} (${recipe.content.recipeId})`, scale);
    const expected = expectedScaledRecipe(recipe, scaled);
    const response = await client.get(recipePath(recipe.content.recipeId, scale));

    expectStatus(response, status.OK, what);
    expectBodyToEqual(response, expected, what);
  },

  /** Fetches `recipe`, at `scale` when given; its first step's text is `text`. */
  async getReturnsFirstStep(recipe, scale, text) {
    const what = withScale(`fetching recipe ${recipe.filename} (${recipe.content.recipeId})`, scale);
    const response = await client.get(recipePath(recipe.content.recipeId, scale));

    expectStatus(response, status.OK, what);
    expectThat(
      response.body?.steps?.[0]?.text === text,
      `a first step that reads "${text}"`,
      response,
      what,
    );
  },

  /** Replies 400 with a JSON error body whose first entry names VALIDATION_ERROR. */
  async getWithScaleIsRejectedAsBadRequest(recipe, scale) {
    const what = withScale(`fetching recipe ${recipe.filename} (${recipe.content.recipeId})`, scale);
    const response = await client.get(recipePath(recipe.content.recipeId, scale));

    expectStatus(response, status.BAD_REQUEST, what);
    expectContentType(response, 'application/json', what);

    const [error] = (response.body && Array.isArray(response.body.errors)) ? response.body.errors : [];

    expectThat(
      error !== undefined
        && error.status === status.BAD_REQUEST
        && error.code === 'VALIDATION_ERROR'
        && error.source === 'recipes-service'
        && error.message === 'Error during validation',
      `an errors list whose first entry has status ${status.BAD_REQUEST}, code VALIDATION_ERROR, `
        + 'source recipes-service and message "Error during validation"',
      response,
      what,
    );
  },

  /**
   * POSTs `draft` to /recipes/validate, as the file `filename` when given. It
   * replies 200 with `expected.valid`, and problems that are exactly
   * `expected.problems` (`<severity> <rule> <path>` each, in order), each with
   * a message.
   */
  async validateReports(draft, expected, filename) {
    const what = `validating a draft named "${draft.recipeName}"${filename ? ` loaded from ${filename}` : ''}`;
    const query = filename === undefined ? '' : `?filename=${encodeURIComponent(filename)}`;
    const response = await client.post(`/recipes/validate${query}`, draft);

    expectStatus(response, status.OK, what);
    expectContentType(response, 'application/json', what);

    const body = response.body || {};
    const problems = Array.isArray(body.problems) ? body.problems : [];

    expectThat(
      body.valid === expected.valid,
      `valid: ${expected.valid}`,
      response,
      what,
    );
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
    expectThat(
      Array.isArray(response.body && response.body.errors)
        && response.body.errors[0].status === status.BAD_REQUEST,
      `an errors list whose first entry has status ${status.BAD_REQUEST}`,
      response,
      what,
    );
  },

  /** Replies 404 with a JSON error body naming RECIPE_NOT_FOUND, at `scale` when given. */
  async getOfUnknownIdIsNotFound(recipeId, scale) {
    const what = withScale(`fetching unknown recipe "${recipeId}"`, scale);
    const response = await client.get(recipePath(recipeId, scale));

    expectStatus(response, status.NOT_FOUND, what);
    expectContentType(response, 'application/json', what);
    expectBodyToEqual(response, {
      errors: [{
        status: status.NOT_FOUND,
        code: 'RECIPE_NOT_FOUND',
        source: 'recipes-service',
        message: 'Recipe not found',
      }],
    }, what);
  },
});

module.exports = {
  createRecipesDriver,
};
