const { randomBytes, randomUUID } = require('crypto');
const nock = require('nock');

/**
 * The GitHub contents API, mocked with nock: the recipes repo the app loads
 * from, as a spec has declared it.
 *
 * The mock collects what it should serve and installs the interceptors only
 * when the app is about to refresh, because the listing has to name every
 * recipe at once. init.js disables real network access, so a call this mock
 * does not answer fails rather than reaching GitHub.
 *
 * The repo path is re-declared here rather than read from lib/, like the
 * status codes: if the app changed where it looks, the mocks should stop
 * answering instead of following it.
 */

const GITHUB_API = 'https://api.github.com';
const CONTENTS_PATH = '/repos/ErikHage/my-recipes/contents/json';

const FIXTURE_PREFIX = 'int';

const uniqueSuffix = () => randomBytes(3).toString('hex');

const aSha = (alias) => `${FIXTURE_PREFIX}-${alias}-${uniqueSuffix()}`;

const titleCase = (alias) => alias
  .split('-')
  .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
  .join(' ');

/**
 * A recipe file as it sits in the repo: `{ filename, sha, content }`, where
 * `content` is the recipe JSON. The file is named after the alias
 * (`tomato-soup` -> `tomato-soup.json`); the sha is random, and the API should
 * never show it.
 *
 * `named` is the recipeName inside the file (default: the alias, title-cased);
 * `nutrition: 'no-serving-size'` leaves the serving size out of the nutrition
 * block, and `nutrition: 'none'` leaves the whole block out. `servings` is the
 * yield. `ingredients` is a list of `{ ingredient, amount, unit, notes }`, written
 * into the file as `{ quantity: { kind: unit, value: amount }, name: ingredient }`.
 * `source` is `{ name, url }`, left out by default.
 * `step` is the text of the first step.
 * `recipeId` is the recipe's id in the API: a new UUID by default, and left out
 * when null.
 */
const aRecipe = ({
  alias, named = titleCase(alias), keywords = [], nutrition = 'some', servings = 4,
  ingredients, source, step = 'Mix everything', recipeId = randomUUID(),
}) => ({
  filename: `${alias}.json`,
  sha: aSha(alias),
  content: {
    ...(recipeId === null ? {} : { recipeId }),
    recipeName: named,
    ...(source === undefined ? {} : { source }),
    prep: { kind: 'minutes', value: 10 },
    cook: { kind: 'minutes', value: 15 },
    yield: { kind: 'servings', value: servings },
    ingredients: ingredients === undefined
      ? [
        { quantity: { kind: 'cups', value: 2 }, name: 'flour', notes: 'sifted' },
        { quantity: { kind: 'whole', value: 2 }, name: 'eggs' },
      ]
      : ingredients.map(({
        ingredient, amount, unit, notes,
      }) => ({
        quantity: { kind: unit, value: amount },
        name: ingredient,
        ...(notes === undefined ? {} : { notes }),
      })),
    steps: [
      { id: 1, text: step },
      { id: 2, text: 'Cook it' },
    ],
    ...(keywords.length > 0 ? { keywords } : {}),
    ...(nutrition === 'none' ? {} : {
      nutrition: {
        ...(nutrition === 'no-serving-size' ? {} : { servingSize: { type: 'cup', value: 1 } }),
        calories: 250, fats: 8, carbohydrates: 35, sugars: 6, protein: 7,
      },
    }),
  },
});

/** The same file after an edit: `changes` to its content, and so a new sha. */
const anEditOf = (recipe, changes) => ({
  ...recipe,
  sha: aSha(recipe.filename),
  content: { ...recipe.content, ...changes },
});

const toFileResponse = (recipe) => ({
  name: recipe.filename,
  sha: recipe.sha,
  encoding: 'base64',
  content: Buffer.from(JSON.stringify(recipe.content)).toString('base64'),
});

const createGithubMock = () => {
  let served = [];
  let listingFailure;

  return {
    /** Adds a recipe file to the repo. */
    serve(recipe) {
      served.push(recipe);
    },

    /** Puts `edited` in the place of `recipe`. */
    replace(recipe, edited) {
      served = served.map((file) => (file === recipe ? edited : file));
    },

    /** Makes the listing fail with this status, whatever else is served. */
    failListing(status) {
      listingFailure = status;
    },

    /** Installs the interceptors for one refresh: the listing, then each file. */
    install() {
      const github = nock(GITHUB_API);

      if (listingFailure !== undefined) {
        github.get(CONTENTS_PATH).reply(listingFailure, { message: 'Server Error' });
        return;
      }

      github.get(CONTENTS_PATH)
        .reply(200, served.map(({ filename, sha }) => ({ name: filename, sha })));
      served.forEach((recipe) => {
        github.get(`${CONTENTS_PATH}/${recipe.filename}`).reply(200, toFileResponse(recipe));
      });
    },

    /** Calls the mock was set up to answer but the app has not made, e.g. `GET https://api.github.com:443/...`. */
    pendingCalls() {
      return nock.pendingMocks();
    },

    /** Forgets what is served and removes every interceptor. */
    reset() {
      served = [];
      listingFailure = undefined;
      nock.cleanAll();
    },
  };
};

module.exports = {
  aRecipe,
  anEditOf,
  createGithubMock,
};
