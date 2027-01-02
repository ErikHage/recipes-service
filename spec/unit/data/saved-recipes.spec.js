const fs = require('fs');
const os = require('os');
const path = require('path');

const SavedRecipes = require('../../../lib/data/saved-recipes');
const logger = require('../../../lib/helpers/logging');

describe('Saved Recipes', () => {
  const files = [{ metadata: { filename: 'pancakes.json' }, recipe: { recipeName: 'Pancakes' } }];
  let directory;
  let filePath;
  let savedRecipes;

  beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), 'saved-recipes-'));
    filePath = path.join(directory, 'data', 'recipes.json');
    savedRecipes = new SavedRecipes(filePath);
    sinon.stub(logger, 'info');
    sinon.stub(logger, 'error');
  });

  afterEach(() => {
    sinon.restore();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  it('should load what was saved last, making the directory it goes in', async () => {
    await savedRecipes.save([]);
    await savedRecipes.save(files);

    expect(await savedRecipes.load()).to.deep.equal(files);
    expect(fs.readdirSync(path.dirname(filePath))).to.deep.equal(['recipes.json']);
    expect(logger.error).to.not.have.been.called();
  });

  it('should load none, and no error, when nothing was saved', async () => {
    expect(await savedRecipes.load()).to.deep.equal([]);
    expect(logger.error).to.not.have.been.called();
  });

  ['[{"metadata":', '{}', 'null'].forEach((content) => {
    it(`should load none, and log it, when the file holds ${content}`, async () => {
      await savedRecipes.save([]);
      fs.writeFileSync(filePath, content);

      expect(await savedRecipes.load()).to.deep.equal([]);
      expect(logger.error).to.have.been.calledWith(
        `Could not read the saved copy of the recipes at ${filePath}`,
      );
    });
  });

  it('should log a copy that cannot be saved, without failing the refresh', async () => {
    fs.writeFileSync(path.join(directory, 'data'), 'a file where the directory should be');

    await savedRecipes.save(files);

    expect(logger.error).to.have.been.calledWith(
      `Could not save a copy of the recipes to ${filePath}`,
    );
  });
});
