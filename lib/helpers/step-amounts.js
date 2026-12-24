/**
 * The amounts written in a recipe's steps.
 *
 * A step holds an amount as a marker, `{{0.5 cups}}`: a number, then a kind
 * spelled as in the ingredient list, or no kind for a plain count (`{{4}}`).
 * Readers never see a marker. They see the amount at the scale they asked for,
 * as a cook writes it: `1/2 cup`.
 */

const { scaleQuantity } = require('./recipe-scaler');

const MARKER = /\{\{([^{}\n]*)\}\}/g;
/** Left by a marker that was not closed, or not opened. A step has no other use for braces. */
const STRAY_BRACES = /\{+|\}+/g;
/** What goes between the braces: a number, then a kind after one space, if there is one. */
const AMOUNT = /^(\d+(?:\.\d+)?)(?: (\S(?:.*\S)?))?$/;

/** The recipes write 1/3 as 0.33, so an amount this close to a fraction is shown as it. */
const TOLERANCE = 0.02;

/** In order of preference: the simplest fraction that is close enough. */
const DENOMINATORS = [1, 2, 3, 4, 8];

/** Weighed in whole numbers and decimals, never in fractions. */
const DECIMAL_KINDS = ['grams'];

/** The words whose singular ends in `ie`. Any other `ies` was a `y`: `berries` -> `berry`. */
const IE_WORD = /^(?:pies|.*(?:brown|cook|smooth|vegg)ies)$/;

const IRREGULAR_SINGULARS = { leaves: 'leaf', loaves: 'loaf', halves: 'half' };

/** `{ kind, value }` for the text between the braces, or null when it is not an amount. */
const parseAmount = (text) => {
  const match = AMOUNT.exec(text);

  if (!match || Number(match[1]) === 0) {
    return null;
  }

  return { kind: match[2] ?? '', value: Number(match[1]) };
};

const formatValue = (value, kind) => {
  if (DECIMAL_KINDS.includes(kind)) {
    return String(value);
  }

  const denominator = DENOMINATORS.find((parts) => {
    const numerator = Math.round(value * parts);
    return numerator > 0 && Math.abs(numerator / parts - value) <= TOLERANCE;
  });

  if (denominator === undefined) {
    return String(value);
  }

  const numerator = Math.round(value * denominator);
  const whole = Math.floor(numerator / denominator);
  const rest = numerator % denominator;

  return [whole > 0 && whole, rest > 0 && `${rest}/${denominator}`].filter(Boolean).join(' ');
};

/** The last word of a kind in the singular: `cups` -> `cup`, `large strips` -> `large strip`. */
const singularOf = (kind) => kind.replace(/\S+$/, (word) => {
  if (IRREGULAR_SINGULARS[word]) {
    return IRREGULAR_SINGULARS[word];
  }
  if (/(?:ch|sh|x|ss|to)es$/.test(word)) {
    return word.slice(0, -2);
  }
  if (/[^aeiou]ies$/.test(word) && !IE_WORD.test(word)) {
    return word.replace(/ies$/, 'y');
  }
  return /[^s]s$/.test(word) ? word.slice(0, -1) : word;
});

/** `{ kind: 'cups', value: 0.5 }` -> `1/2 cup`. An amount of 1 or less takes the singular. */
const formatAmount = ({ kind, value }) => {
  const shown = formatValue(value, kind);

  if (kind === '') {
    return shown;
  }

  const isPlural = value > 1 && shown !== '1';

  return `${shown} ${isPlural ? kind : singularOf(kind)}`;
};

/**
 * The step's text with each marker written out at `scale`. A marker that is
 * not an amount, or has no partner, loses its braces and keeps its words, so
 * no reader sees one.
 */
const renderText = (text, scale) => text.replace(MARKER, (_, content) => {
  const amount = parseAmount(content);

  if (amount === null) {
    return content;
  }

  return formatAmount(scale === 1 ? amount : scaleQuantity(amount, scale));
}).replace(STRAY_BRACES, '');

/** A copy of `recipe` with its step amounts written out. The recipe passed in is not modified. */
const renderSteps = (recipe, scale) => ({
  ...recipe,
  steps: recipe.steps.map((step) => (
    typeof step.text === 'string' ? { ...step, text: renderText(step.text, scale) } : step)),
});

/**
 * The markers in `text`: `amounts`, a `{ kind, value }` for each one that can
 * be read, and `malformed`, the text of each one that cannot, or of braces
 * with no partner.
 */
const readMarkers = (text) => {
  const amounts = [];
  const malformed = [];

  const rest = text.replace(MARKER, (marker, content) => {
    const amount = parseAmount(content);

    if (amount === null) {
      malformed.push(marker);
    } else {
      amounts.push(amount);
    }
    return '';
  });

  malformed.push(...(rest.match(STRAY_BRACES) ?? []));

  return { amounts, malformed };
};

module.exports = {
  readMarkers,
  renderSteps,
};
