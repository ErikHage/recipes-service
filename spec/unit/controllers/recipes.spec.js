const RecipesController = require('../../../lib/controllers/recipes');

const serializer = require('../../../lib/serializers/recipes');

const SOMETHING_WENT_WRONG = new Error('Something went wrong');

describe('Recipes Controller', () => {
  let recipesControllerInstance;
  let recipesServiceStub;
  let req;
  let res;
  let next;

  const recipeId = 'some-recipe-id';

  beforeEach(() => {
    recipesServiceStub = {
      getRecipes: sinon.stub(),
      getRecipe: sinon.stub(),
      validateRecipe: sinon.stub(),
    };
    res = {
      status: sinon.stub().returnsThis(),
      send: sinon.stub().returnsThis(),
    };
    next = sinon.stub();

    recipesControllerInstance = new RecipesController(recipesServiceStub);
  });

  afterEach(() => {
    sinon.restore();
  });

  describe('#getRecipes', () => {
    it('should fetch the recipe names and ids', async () => {
      const serviceResponse = {};
      const serializerResponse = {};

      sinon.stub(serializer.getRecipes, 'toResponse').returns(serializerResponse);
      recipesServiceStub.getRecipes.resolves(serviceResponse);

      req = {};

      await recipesControllerInstance.getRecipes(req, res, next);

      expect(res.status).to.have.been.calledWith(200);
      expect(res.send).to.have.been.calledWith(serializerResponse);
      expect(next).to.not.have.been.called();
      expect(recipesServiceStub.getRecipes).to.have.been.called();
      expect(serializer.getRecipes.toResponse).to.have.been.calledWith(serviceResponse);
    });

    it('should pass errors to next', async () => {
      recipesServiceStub.getRecipes.rejects(SOMETHING_WENT_WRONG);

      req = {};

      await recipesControllerInstance.getRecipes(req, res, next);

      expect(res.status).to.not.have.been.called();
      expect(res.send).to.not.have.been.called();
      expect(next).to.have.been.calledWith(SOMETHING_WENT_WRONG);
      expect(recipesServiceStub.getRecipes).to.have.been.called();
    });
  });

  describe('#getRecipe', () => {
    it('should fetch the recipe for the given id', async () => {
      const serviceResponse = {};
      const serializerResponse = {};

      sinon.stub(serializer.getRecipe, 'toResponse').returns(serializerResponse);
      recipesServiceStub.getRecipe.resolves(serviceResponse);

      req = {
        params: {
          recipeId,
        },
      };

      await recipesControllerInstance.getRecipe(req, res, next);

      expect(res.status).to.have.been.calledWith(200);
      expect(res.send).to.have.been.calledWith(serializerResponse);
      expect(next).to.not.have.been.called();
      expect(recipesServiceStub.getRecipe).to.have.been.calledWith(recipeId, 1);
      expect(serializer.getRecipe.toResponse).to.have.been.calledWith(serviceResponse);
    });

    it('should pass the scale from the query to the service as a number', async () => {
      sinon.stub(serializer.getRecipe, 'toResponse').returns({});
      recipesServiceStub.getRecipe.resolves({});

      req = {
        params: { recipeId },
        query: { scale: '3' },
      };

      await recipesControllerInstance.getRecipe(req, res, next);

      expect(res.status).to.have.been.calledWith(200);
      expect(next).to.not.have.been.called();
      expect(recipesServiceStub.getRecipe).to.have.been.calledWith(recipeId, 3);
    });

    ['0', '4', '1.5', 'two', ''].forEach((scale) => {
      it(`should pass a VALIDATION_ERROR to next for scale "${scale}"`, async () => {
        req = {
          params: { recipeId },
          query: { scale },
        };

        await recipesControllerInstance.getRecipe(req, res, next);

        expect(res.status).to.not.have.been.called();
        expect(recipesServiceStub.getRecipe).to.not.have.been.called();
        expect(next).to.have.been.calledOnce();
        expect(next.firstCall.args[0].code).to.equal('VALIDATION_ERROR');
        expect(next.firstCall.args[0].status).to.equal(400);
      });
    });

    it('should pass errors to next', async () => {
      recipesServiceStub.getRecipe.rejects(SOMETHING_WENT_WRONG);

      req = {
        params: {
          recipeId,
        },
      };

      await recipesControllerInstance.getRecipe(req, res, next);

      expect(res.status).to.not.have.been.called();
      expect(res.send).to.not.have.been.called();
      expect(next).to.have.been.calledWith(SOMETHING_WENT_WRONG);
      expect(recipesServiceStub.getRecipe).to.have.been.calledWith(recipeId, 1);
    });
  });

  describe('#validateRecipe', () => {
    it('should check the recipe in the body and send the problems', async () => {
      const recipe = { recipeName: 'Some Recipe' };
      const problems = [];
      const serializerResponse = {};

      sinon.stub(serializer.validateRecipe, 'toResponse').returns(serializerResponse);
      recipesServiceStub.validateRecipe.resolves(problems);

      req = { body: recipe };

      await recipesControllerInstance.validateRecipe(req, res, next);

      expect(res.status).to.have.been.calledWith(200);
      expect(res.send).to.have.been.calledWith(serializerResponse);
      expect(next).to.not.have.been.called();
      expect(recipesServiceStub.validateRecipe).to.have.been.calledWith(recipe, undefined);
      expect(serializer.validateRecipe.toResponse).to.have.been.calledWith(problems);
    });

    it('should pass the file name from the query to the service', async () => {
      sinon.stub(serializer.validateRecipe, 'toResponse').returns({});
      recipesServiceStub.validateRecipe.resolves([]);

      req = { body: {}, query: { filename: 'apple-sauce.json' } };

      await recipesControllerInstance.validateRecipe(req, res, next);

      expect(res.status).to.have.been.calledWith(200);
      expect(recipesServiceStub.validateRecipe).to.have.been.calledWith({}, 'apple-sauce.json');
    });

    ['apple-sauce', '../secrets.json', 'a/b.json', ''].forEach((filename) => {
      it(`should pass a VALIDATION_ERROR to next for a file name of "${filename}"`, async () => {
        req = { body: {}, query: { filename } };

        await recipesControllerInstance.validateRecipe(req, res, next);

        expect(recipesServiceStub.validateRecipe).to.not.have.been.called();
        expect(next.firstCall.args[0].code).to.equal('VALIDATION_ERROR');
      });
    });

    [undefined, [], 'text', 7].forEach((body) => {
      it(`should pass a VALIDATION_ERROR to next for a body of ${JSON.stringify(body)}`, async () => {
        req = { body };

        await recipesControllerInstance.validateRecipe(req, res, next);

        expect(res.status).to.not.have.been.called();
        expect(recipesServiceStub.validateRecipe).to.not.have.been.called();
        expect(next.firstCall.args[0].code).to.equal('VALIDATION_ERROR');
        expect(next.firstCall.args[0].status).to.equal(400);
      });
    });

    it('should pass errors to next', async () => {
      recipesServiceStub.validateRecipe.rejects(SOMETHING_WENT_WRONG);

      req = { body: {} };

      await recipesControllerInstance.validateRecipe(req, res, next);

      expect(res.status).to.not.have.been.called();
      expect(next).to.have.been.calledWith(SOMETHING_WENT_WRONG);
    });
  });
});
