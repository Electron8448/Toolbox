import { field, tool } from '../../tool-fields.js';
import { solveMaths } from '../../../calculator/maths-solver.js';

export default {
  name:'Arithmetic',
  tools:[{
    ...tool('/maths/arithmetic', 'maths-solver', 'Maths Solver',
      'Solve arithmetic calculations and see the working for long division.',
      [field('problem','Maths question','text')], solveMaths,
      'Use +, −, ×, ÷ and brackets, or enter long division such as 32 ) 2,528.'),
    action:'Calculate Answer',
    examples:{field:'problem', values:['32 ) 2,528','33 ⟌ 627','456 ÷ 12','25 × 16','145 + 278','500 - 237']}
  }]
};
