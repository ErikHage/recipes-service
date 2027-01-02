const { mkdir, readFile, rename, writeFile } = require('fs/promises');
const path = require('path');

const logger = require('../helpers/logging');

/**
 * The recipe files of the last refresh that worked, kept on disk for a start while GitHub is
 * down. They are saved as GitHub served them, without derived fields, so a newer version of
 * the service can read what an older one saved.
 *
 * Neither method rejects: a copy that can't be saved or read is logged, and GitHub's is used.
 */
class SavedRecipes {
  constructor(filePath) {
    this.filePath = filePath;
  }

  /** Saves `files`, each `{ metadata, recipe }`, in the place of the last copy. */
  async save(files) {
    const partialPath = `${this.filePath}.partial`;

    try {
      await mkdir(path.dirname(this.filePath), { recursive: true });
      // Renamed once it is whole, so a stop partway leaves the last copy as it was
      await writeFile(partialPath, JSON.stringify(files));
      await rename(partialPath, this.filePath);
    } catch (err) {
      logger.error(`Could not save a copy of the recipes to ${this.filePath}`);
      logger.error(err);
    }
  }

  /** The files last saved, or none. */
  async load() {
    try {
      const files = JSON.parse(await readFile(this.filePath, 'utf8'));

      if (!Array.isArray(files)) {
        throw new Error('The saved copy is not a list of recipes');
      }
      return files;
    } catch (err) {
      if (err.code === 'ENOENT') {
        logger.info(`No saved copy of the recipes at ${this.filePath}`);
      } else {
        logger.error(`Could not read the saved copy of the recipes at ${this.filePath}`);
        logger.error(err);
      }
      return [];
    }
  }
}

module.exports = SavedRecipes;
