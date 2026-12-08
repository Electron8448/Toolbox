import { compileExpression } from './expression.js';

const formatter = new Intl.NumberFormat('en-GB', {maximumSignificantDigits:12});
const format = number => formatter.format(Object.is(number, -0) ? 0 : number);

export function solveMaths({problem}) {
  const input = String(problem ?? '').trim();
  if (!input) throw new Error('Please enter a calculation.');
  if (input.length > 240) throw new Error('Use a calculation of at most 240 characters.');

  const longDivision = /^([+-]?[\d,]+(?:\.\d+)?)\s*[)⟌⟍]\s*([+-]?[\d,]+(?:\.\d+)?)$/.exec(input);
  if (longDivision) {
    const divisor = Number(longDivision[1].replaceAll(',', ''));
    const dividend = Number(longDivision[2].replaceAll(',', ''));
    if (!Number.isFinite(divisor) || !Number.isFinite(dividend)) throw new Error('Please enter valid numbers.');
    if (divisor === 0) throw new Error('You cannot divide by zero.');
    const answer = dividend / divisor;
    if (!Number.isFinite(answer)) throw new Error('The result is outside the supported numeric range.');
    const quotient = Math.trunc(answer);
    const product = divisor * quotient;
    const remainder = dividend - product;
    const working = [
      'Step 1: Set up the division.', format(dividend) + ' ÷ ' + format(divisor), '',
      'Step 2: Divide.', 'How many times does ' + format(divisor) + ' go into ' + format(dividend) + '?', '',
      'Step 3: Multiply.', format(divisor) + ' × ' + format(quotient) + ' = ' + format(product), '',
      'Step 4: Subtract.', format(dividend) + ' - ' + format(product) + ' = ' + format(remainder), '',
      ...(remainder === 0 ? ['There is no remainder.', 'Final answer: ' + format(answer)] :
        ['Quotient: ' + format(quotient), 'Remainder: ' + format(remainder), 'Decimal answer: ' + format(answer)])
    ].join('\n');
    return {text:'Answer: ' + format(answer) + '\n\n' + working};
  }

  const expression = input.replaceAll(',', '').replaceAll('×', '*').replaceAll('÷', '/')
    .replaceAll('−', '-').replace(/\s/g, '');
  if (!expression || !/^[\d.()+*/-]+$/.test(expression)) throw new Error('Please enter a valid calculation.');
  const answer = compileExpression(expression)(0);
  if (!Number.isFinite(answer)) throw new Error('You cannot divide by zero or use a result outside the supported numeric range.');
  return {text:'Answer: ' + format(answer) + '\n\nYour calculation:\n' + input + '\n\nAnswer:\n' + format(answer)};
}
