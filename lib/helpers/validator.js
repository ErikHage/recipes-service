const errorFactory = require('../error/error-factory');

const joiOptions = {
  stripUnknown: true,
};

/** Returns the validated object, with Joi's conversions and defaults applied. */
const validate = (obj, schema, errOverride) => {
  const result = schema.validate(obj, joiOptions);

  if (result.error) {
    if (errOverride) {
      throw errOverride;
    } else {
      throw errorFactory.getErrorFromCode('VALIDATION_ERROR', { obj }, result.error);
    }
  }

  return result.value;
};

module.exports = {
  validate,
};
