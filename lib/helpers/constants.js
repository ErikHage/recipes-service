module.exports = {
  errorFields: ['status', 'code', 'source', 'details', 'message'],
  statusCodes: {
    OK: 200,
  },
  defaultSavedRecipesPath: './data/recipes.json',
  githubConfig: {
    owner: 'ErikHage',
    recipesRepo: 'my-recipes',
  },
};
