const logger = require('../helpers/logging');
const { isRecipeId } = require('../helpers/recipe-standards');

const buildFilterMatchString = (recipe) => {
  let filterMatchString = recipe.recipeName.split(' ').join('.');

  if (recipe.keywords && recipe.keywords.length > 0) {
    filterMatchString = `${filterMatchString}.${recipe.keywords.join('.')}`;
  }

  return filterMatchString.toLowerCase();
};

/** Each ingredient's name once, in the recipe's order: a recipe can list one ingredient twice. */
const ingredientNamesOf = ({ ingredients = [] }) => (
  [...new Set(ingredients.map(({ name }) => name))]
);

/** Those of them that the recipe can do without: every line that has the name says "optional". */
const optionalIngredientNamesOf = (recipe) => {
  const { ingredients = [] } = recipe;
  const isNeeded = (wanted) => ingredients
    .some(({ name, notes }) => name === wanted && !/\boptional\b/i.test(notes ?? ''));

  return ingredientNamesOf(recipe).filter(name => !isNeeded(name));
};

/**
 * Adds a recipe under the `recipeId` in its file. A file with no usable id, or with the id of
 * a file already added, is left out: any other address for it would not be permanent. Files
 * come in the order GitHub lists them, so the same one of two keeps the id at every refresh.
 */
const addRecipe = (cache, metadata, recipe) => {
  const { filename } = metadata;
  const { recipeId } = recipe;

  if (!isRecipeId(recipeId)) {
    logger.error(`Left out ${filename}: its recipeId is not a lowercase version 4 UUID`);
    return;
  }
  if (cache[recipeId]) {
    logger.error(`Left out ${filename}: ${cache[recipeId].filename} has the same recipeId, ${recipeId}`);
    return;
  }

  // eslint-disable-next-line no-param-reassign
  cache[recipeId] = {
    ...metadata,
    ...recipe,
    filterMatchString: buildFilterMatchString(recipe),
  };
};

/** The cache that `files` make, each `{ metadata, recipe }`. */
const buildCache = (files) => {
  const cache = {};
  files.forEach(({ metadata, recipe }) => addRecipe(cache, metadata, recipe));

  return cache;
};

/** The recipes by `recipeId`, the permanent UUID in each file. */
class RecipeCache {
  constructor(recipesDatasource, savedRecipes) {
    this.recipesDatasource = recipesDatasource;
    this.savedRecipes = savedRecipes;
    this.cache = {};
  }

  /**
   * Loads every recipe, then replaces the cache in one go, and the saved copy. The new cache
   * starts empty, so a file that was renamed, deleted or given another id leaves nothing
   * behind, and a refresh that fails leaves the previous cache and copy as they were.
   */
  async refreshCache() {
    try {
      logger.info('refreshing cache');

      const files = [];
      const recipeMetadata = await this.recipesDatasource.getRecipes();

      logger.info(`fetched ${recipeMetadata.length} metadata records`);

      for (let i = 0; i < recipeMetadata.length; i++) {
        const metadata = recipeMetadata[i];
        // eslint-disable-next-line no-await-in-loop
        const recipe = await this.recipesDatasource.getRecipe(metadata.filename);
        files.push({ metadata, recipe });

        if (i % 10 === 0 && i > 0) {
          logger.info(`fetched ${i} recipes`);
        }
      }

      this.cache = buildCache(files);

      logger.info(`fetched ${Object.keys(this.cache).length} recipes`);

      await this.savedRecipes.save(files);
    } catch (err) {
      logger.error('Error refreshing cache');
      logger.error(err);
      throw err;
    }
  }

  /** Fills the cache from the saved copy. Resolves to whether it has any recipes. */
  async loadSavedCopy() {
    this.cache = buildCache(await this.savedRecipes.load());

    const { length } = Object.keys(this.cache);
    logger.info(`loaded ${length} saved recipes`);

    return length > 0;
  }

  getRecipesMetadata() {
    return Object.values(this.cache).map(recipe => ({
      recipeId: recipe.recipeId,
      filename: recipe.filename,
      name: recipe.name,
      filterMatchString: recipe.filterMatchString,
      keywords: recipe.keywords || [],
      ingredientNames: ingredientNamesOf(recipe),
      optionalIngredientNames: optionalIngredientNamesOf(recipe),
    }));
  }

  /** `{ filename, recipeId }` for each cached recipe. */
  getRecipeFiles() {
    return Object.values(this.cache).map(recipe => ({
      filename: recipe.filename,
      recipeId: recipe.recipeId,
    }));
  }

  getRecipe(recipeId) {
    // Every object also has a `constructor` and the like, which are not recipes
    const isCached = Object.prototype.hasOwnProperty.call(this.cache, recipeId);

    return isCached ? this.cache[recipeId] : undefined;
  }
}

module.exports = RecipeCache;
