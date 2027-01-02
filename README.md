# recipes-service

A read-only REST API for recipes. The recipes are stored as JSON files in the `json/` directory of the GitHub repo [`ErikHage/my-recipes`](https://github.com/ErikHage/my-recipes). This service is the backend for `voracious-appetite-app`.

## Features

- **Recipes come from GitHub.** Every recipe file is loaded through the GitHub contents API (`@octokit/rest`) into an in-memory cache, keyed by the `recipeId` in each file, a permanent UUID. Editing or renaming a file keeps its recipe's address.
  - A file whose `recipeId` is missing or not a lowercase v4 UUID is left out, and logged as an error.
  - When files share a `recipeId`, the first in GitHub's listing (by file name) keeps it. The others are left out, and logged as errors.
- **Served from the cache.** The cache is filled at startup and replaced every 24 hours, so a deleted file's recipe goes too. API requests never call GitHub.
  - Each load that works is also saved to a file. At startup the service serves that copy until GitHub's recipes are loaded, so it can start while GitHub is down.
  - If the first load at startup fails and there is no saved copy, the process exits with code `69`.
  - If a later refresh fails, the error is logged, the service keeps serving the previous cache, and it tries again every 10 minutes.
- **Derived fields:**
  - **Display name** comes from the filename (`tomato-soup.json` → `Tomato Soup`).
  - **`filterMatchString`** is a lowercase string of the recipe name and keywords joined with `.` (e.g. `pancakes.breakfast.sweet`), for client-side search. A recipe with no keywords gets its name alone.
  - **`ingredientNames`** has the name of each ingredient once, in the recipe's order, even when the recipe lists it twice.
  - **`optionalIngredientNames`** has those of them whose notes say "optional" (e.g. `diced, optional`). An ingredient listed twice is there only if both say so.
- **CORS** is allowed from any origin.

## API

Base path: `/api/recipes-service`

| Method | Path                  | Description                  |
|--------|-----------------------|------------------------------|
| GET    | `/recipes`            | Lists every recipe (summary) |
| GET    | `/recipes/:recipeId`  | Gets one full recipe, optionally scaled |
| POST   | `/recipes/validate`   | Checks a recipe against the recipe standards |

### `GET /recipes`

```sh
curl http://localhost:3000/api/recipes-service/recipes
```

`200 OK`:

```json
[
  {
    "recipeId": "3f2b8c1e-9d4a-4b6e-8f1a-2c3d4e5f6a7b",
    "filename": "pancakes.json",
    "recipeName": "Pancakes",
    "filterMatchString": "pancakes.breakfast.sweet",
    "keywords": ["breakfast", "sweet"],
    "ingredientNames": ["flour", "walnuts"],
    "optionalIngredientNames": ["walnuts"]
  }
]
```

### `GET /recipes/:recipeId`

`recipeId` is the `recipeId` returned by `GET /recipes`, which is the UUID in the recipe's file.

```sh
curl http://localhost:3000/api/recipes-service/recipes/3f2b8c1e-9d4a-4b6e-8f1a-2c3d4e5f6a7b
```

`200 OK`:

```json
{
  "recipeId": "3f2b8c1e-9d4a-4b6e-8f1a-2c3d4e5f6a7b",
  "recipeName": "Pancakes",
  "source": { "name": "Good Eats", "url": "https://example.com/pancakes" },
  "prep": { "kind": "minutes", "value": 10 },
  "cook": { "kind": "minutes", "value": 15 },
  "yield": { "kind": "servings", "value": 4 },
  "ingredients": [
    { "quantity": { "kind": "cups", "value": 2 }, "name": "flour", "notes": "sifted" }
  ],
  "steps": [
    { "id": 1, "text": "Mix everything" }
  ],
  "keywords": ["breakfast", "sweet"],
  "nutrition": {
    "servingSize": { "type": "cup", "value": 1 },
    "calories": 250, "fats": 8, "carbohydrates": 35, "sugars": 6, "protein": 7
  }
}
```

- `source` is left out if the recipe has none, and so is its `url`.
- If the recipe has no nutrition data, `nutrition` is `{}`.
- If the nutrition data has no `servingSize`, it is `{ "type": "", "value": null }`.
- An unknown `recipeId` returns `404`:

```json
{ "errors": [{ "status": 404, "code": "RECIPE_NOT_FOUND", "source": "recipes-service", "message": "Recipe not found" }] }
```

#### Scaling a recipe

Add `?scale=2` or `?scale=3` to get the recipe with its ingredients and yield multiplied.

```sh
curl "http://localhost:3000/api/recipes-service/recipes/3f2b8c1e-9d4a-4b6e-8f1a-2c3d4e5f6a7b?scale=2"
```

- **`scale` is `1`, `2` or `3`.** With no `scale`, or `scale=1`, the recipe comes back as saved, apart from the amounts in its steps (see below). Any other value returns `400` with `VALIDATION_ERROR` as the first entry in `errors`.
- **Only the yield, the ingredient quantities and the amounts in the steps change.** Nutrition stays per serving, and everything else comes back as saved.
- **Each scaled value is a number.** A blank value (`""`) stays blank, and so does a value that isn't a number.
- **Fractions are read.** A value can be a simple fraction (`"1/2"`, `"3/2"`) or a whole number and a fraction with one or more spaces between them (`"1 1/2"`). Spaces before and after the value are allowed. In the second form, the fraction must be less than 1 and not 0. Any other text stays as it is at every scale. That includes `"1/0"`, `"-1/2"`, `"1 / 2"`, `"1-1/2"`, `"1/2 cup"` and vulgar fraction characters (`"½"`). At scale 1 a fraction comes back as the saved string.
- **Thirds are read as thirds.** A value within 0.02 of an eighth or a third is taken as that amount, so `0.33` × 3 is `1`. Scaled values are rounded to 2 decimal places.
- **Some units move up to a larger unit** when the scaled amount is easy to measure there. A converted kind is always the plural (`cups`).

  | From | To | When the amount in the new unit is |
  |------|----|------------------------------------|
  | teaspoons | tablespoons | at least 1, in steps of ½ |
  | teaspoons, tablespoons, fluid ounces | cups | at least ¼, in steps of ¼ or ⅓ |
  | ounces | pounds | at least 1, in steps of ¼ |

  The largest unit that fits is used. For example, 2 tablespoons × 2 is `0.25 cups`, but 3 tablespoons × 2 stays `6 tablespoons`. Nothing converts up to pints, quarts or gallons, or into fluid ounces. Grams stay grams.
- **Units are matched in any case, singular or plural** (`Tablespoon`, `cup`). Other kinds (`large`, `cloves`, `15 oz cans`, `""`) are multiplied and keep their kind. The yield's kind is never converted.

#### Amounts in steps

A recipe file holds an amount in a step as a marker, e.g. `Add the {{0.5 cups}} brown sugar.` The service writes each marker out at every scale, 1 included, so a client never sees one:

| Marker | `scale=1` | `scale=2` |
|--------|-----------|-----------|
| `{{0.5 cups}}` | `1/2 cup` | `1 cup` |
| `{{2 tablespoons}}` | `2 tablespoons` | `1/4 cup` |
| `{{4}}` | `4` | `8` |

- **Amounts scale and convert** by the same rules as the ingredients.
- **An amount near a half, third, quarter or eighth is shown as a fraction**, within 0.02. Any other amount, and any amount in grams, stays a decimal.
- **An amount of 1 or less takes the singular** (`1/2 cup`, `1 clove`).
- **An amount with no marker never scales**, e.g. `1 tablespoon at a time`.
- **A marker that is not an amount**, such as `{{half cup}}`, or one that is not closed, loses its braces and keeps its words. `POST /recipes/validate` reports it as an error.

### `POST /recipes/validate`

Checks a recipe against the rules in [my-recipes' `STANDARDS.md`](https://github.com/ErikHage/my-recipes/blob/master/STANDARDS.md), and against the recipes in the cache. The body is the recipe JSON, as it would be saved. The service saves nothing.

```sh
curl -X POST -H 'content-type: application/json' -d @crispy-oven-fries.json \
  http://localhost:3000/api/recipes-service/recipes/validate
```

`200 OK`, for any JSON object, whatever its problems:

```json
{
  "valid": false,
  "problems": [
    {
      "path": "ingredients[0].quantity.value",
      "rule": "ingredients.quantity.value",
      "message": "Use a number of 0 or more, e.g. 0.5, not text.",
      "severity": "error"
    }
  ]
}
```

- **`valid`** is `true` when there is no error. Warnings do not make a recipe invalid.
- **`path`** names the field, e.g. `steps[2].text`. It is `""` for the whole recipe.
- **`rule`** is named after the `STANDARDS.md` heading the rule comes from.
- **`severity`:**
  - `error` for a rule that can be checked exactly: the keys and their order, a `source` with a name and, if it has a `url`, an `http` or `https` one, types, a lowercase v4 `recipeId`, `minutes` or `hours`, steps numbered from 1, a step marker that is not an amount, all six nutrition values, and an abbreviated unit.
  - `warning` for a rule that needs a guess: plural kinds, title case, lowercase notes and keywords, 2 to 5 keywords, more than two decimal places, and how a step writes a temperature, a time range or its full stop.
- **`?filename=apple-sauce.json`** (optional) says which file the recipe was loaded from. Without it, the file is the one the name gives (`Applesauce` → `applesauce.json`). Given, a name that gives another file is a warning.
- **Against the cache:** a `recipeId` that another file uses is an error. When the recipe's file exists, a warning says the recipe replaces it. The cache can be up to a day old, and does not hold a file that was left out for its `recipeId`.
- An ingredient amount of `0` is allowed. The recipes use it for an amount to taste.
- A body that is not a JSON object (`[]`, `"text"`) returns `400`.

Every error the API raises comes back as JSON in this `errors` shape. An unexpected failure returns `500` with a generic message, so internal details (e.g. from GitHub) aren't exposed. Paths outside the API still get Express's default HTML 404.

## Recipe file format

Each file in `my-recipes/json/` is named in kebab case (e.g. `tomato-soup.json`). It has the same fields as the `GET /recipes/:recipeId` response.

- **Required:** `recipeId` (a lowercase v4 UUID that no other file has; never change it), `recipeName`, `prep`, `cook`, `yield`, `ingredients` and `steps`.
- **Optional:** `source` (and its `url`), `keywords`, `nutrition` (and its `servingSize`) and an ingredient's `notes`.
- **Ingredient kinds** are lowercase plurals. Use `fluid ounces` for a liquid measured by volume and `ounces` for weight, since scaling converts the two differently.

## Configuration

The service reads environment variables, either from the environment or from a `.env` file in the project root:

| Variable           | Required | Default | Description |
|--------------------|----------|---------|-------------|
| `GITHUB_API_TOKEN` | Yes      | —       | GitHub token with read access to the recipes repo's contents. If it's missing, the service logs an error and exits at startup. |
| `PORT`             | No       | `3000`  | The port the server listens on. |
| `SAVED_RECIPES_PATH` | No     | `./data/recipes.json` | The file that holds the saved copy of the recipes. |
| `LOG_LEVEL`        | No       | `debug` | The lowest level that is logged: `error`, `warn`, `info`, `verbose`, `debug` or `silly`. The Docker image sets `warn`, so production logs only warnings and errors. Any other value stops the service at startup. |

Example `.env`:

```sh
GITHUB_API_TOKEN=<your-github-token>
PORT=3000
LOG_LEVEL=debug
```

**Other settings** are set in code:

- **Recipe source:** the GitHub owner and repo are `githubConfig.owner` and `githubConfig.recipesRepo` in `lib/helpers/constants.js`. Change them there to use a different repo.
- **Logging** (winston, `lib/helpers/logging.js`): every message at `LOG_LEVEL` or above goes to the console and to `./logs/rwb.log`. The file rotates at 10 files of 10 MB each. A handled client error (`4xx`) is logged as a warning, and any other handled error as an error.

## Running

Requires **Node.js 20 or newer**. The Docker image uses Node 24.

```sh
npm install
npm start
```

With Docker:

```sh
docker build -t recipes-service .
docker run -p 3000:3000 -e GITHUB_API_TOKEN=<your-github-token> -v recipes-data:/srv/package/data recipes-service
```

The volume keeps the saved copy of the recipes when the container is replaced. Without it, a new container can't start while GitHub is down.

## Development

| Script                     | Description |
|----------------------------|-------------|
| `npm run test:unit`        | Unit tests (`spec/unit`) |
| `npm run test:integration` | Integration tests (`spec/integration`). They run the app in-process and mock GitHub with nock, so there's no network access. |
| `npm run test:acceptance`  | Acceptance tests (`spec/acceptance`) against a running service. See below. |
| `npm run lint`             | ESLint (airbnb-base). Use `lint-fix` to auto-fix. |
| `npm run coverage`         | Unit test coverage, written to `spec/coverage` |
| `npm run coverage-check`   | Runs the unit tests and enforces the thresholds in `.nycrc` |
| `npm run coverage-update`  | Raises the thresholds in `.nycrc` to the current coverage |

The unit and integration tests set a dummy `GITHUB_API_TOKEN`, so no real token is needed.

### Integration tests

These tests run the app in-process with supertest and mock GitHub with nock. Each test declares the recipes GitHub serves, then loads them into the app's cache:

```js
await github.hasRecipe('recipe: tomato-soup', 'nutrition: none');
await recipeCache.refresh('expect: succeeds');

await recipes.checkRecipe('recipe: tomato-soup');
```

They're organized like the acceptance tests below: specs in `spec/integration/`, with DSL modules, drivers and support in `spec/helpers/integration/`. Since the recipes are fixtures, drivers check exact values. After each test, `cleanup` removes the mocks, empties the app's recipe cache and deletes its saved copy, which is in the system's temporary directory. `lib/` is required only by `spec/helpers/integration/support/app.js` and `init.js`.

GitHub Actions runs them on every push to `master` and every pull request (`.github/workflows/docker-image.yml`). The Docker image is built and published only if they pass.

### Acceptance tests

Black-box tests that call the running service over real HTTP. They use the live recipes from GitHub, so they check shape and rules rather than specific recipes.

```sh
npm start                  # in one terminal; needs a valid GITHUB_API_TOKEN. Wait for "Recipe cache primed"
npm run test:acceptance    # in another
```

They call `http://localhost:3000/api/recipes-service` by default. To change that, set `ACCEPTANCE_BASE_URL` (and optionally `ACCEPTANCE_REQUEST_TIMEOUT_MS`) in the shell or in `spec/helpers/acceptance/.env.acceptance`; see `.env.acceptance.example` there. Before any test runs, a check stops the suite with a message if the service is unreachable, returns an error, or has no recipes.

**How they're organized:**
- **Specs** (`spec/acceptance/`) are written as prose, using `"name: value"` steps.
- **DSL modules** (`spec/helpers/acceptance/dsl/`) parse those steps with [`@feral-auth/ts-simple-dsl`](https://www.npmjs.com/package/@feral-auth/ts-simple-dsl). It follows semver from 1.0.0, so it's installed with a `^1` range.
- **Drivers** (`spec/helpers/acceptance/drivers/`) make the HTTP calls and hold every assertion.

Nothing in the suite requires `lib/`. If the service gets something wrong, the test checks what it does today and is marked `// DocumentsCurrentBehavior`, with a note saying what it should do. There are none at the moment.

Feature notes and decisions are kept in [`ai-changelogs`](https://github.com/ErikHage/ai-changelogs): as [issues](https://github.com/ErikHage/ai-changelogs/tree/master/issues), and before 2026-12-30 as [changelogs](https://github.com/ErikHage/ai-changelogs/tree/master/archived/projects/recipes-service).
