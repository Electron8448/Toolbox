import { test, expect } from '@playwright/test';

const path='/maths/arithmetic/maths-solver';

test('Maths Solver is discoverable through Maths, Arithmetic and global search', async ({ page }) => {
  await page.goto('/maths');
  await page.getByRole('link',{name:'Arithmetic',exact:true}).click();
  await page.getByRole('link',{name:/^Maths Solver/}).click();
  await expect(page).toHaveURL(path);
  await expect(page.getByRole('heading',{name:'Maths Solver',level:1})).toBeVisible();
  await page.goto('/search?q=maths+solver');
  await page.getByRole('link',{name:/^Maths Solver Maths/}).click();
  await expect(page).toHaveURL(path);
});

test('all supplied example buttons calculate their answers', async ({ page }) => {
  await page.goto(path);
  const examples=page.getByRole('group',{name:'Try an example'});
  for (const [question,answer] of [
    ['32 ) 2,528','79'],['33 ⟌ 627','19'],['456 ÷ 12','38'],
    ['25 × 16','400'],['145 + 278','423'],['500 - 237','263']
  ]) {
    await examples.getByRole('button',{name:question,exact:true}).click();
    await expect(page.getByRole('textbox',{name:'Maths question'})).toHaveValue(question);
    await expect(page.locator('.standard-result pre')).toContainText('Answer: '+answer);
  }
});

test('long division shows working, quotient and remainder and can be reset', async ({ page }) => {
  await page.goto(path);
  const question=page.getByRole('textbox',{name:'Maths question'});
  await question.fill('3 ) 10');
  await question.press('Enter');
  const result=page.getByRole('region',{name:'Result',exact:true});
  await expect(result).toContainText('Step 1: Set up the division.');
  await expect(result).toContainText('Step 4: Subtract.');
  await expect(result).toContainText('Quotient: 3');
  await expect(result).toContainText('Remainder: 1');
  await expect(result).toContainText('Decimal answer: 3.33333333333');
  await page.getByRole('button',{name:'Reset',exact:true}).click();
  await expect(question).toHaveValue('');
  await expect(result).toBeHidden();
});

test('brackets, signs and decimals work while invalid calculations and zero divisors fail clearly', async ({ page }) => {
  await page.goto(path);
  const question=page.getByRole('textbox',{name:'Maths question'});
  for (const [input,answer] of [['(2 + 3) × 4','20'],['-3*(2+4)/2','-9'],['1.5 + 2.25','3.75']]) {
    await question.fill(input);
    await question.press('Enter');
    await expect(page.locator('.standard-result pre')).toContainText('Answer: '+answer);
  }
  for (const input of ['0 ) 10', '10 / 0', '1/(2-2)', 'hello', '2 +', '(2 + 3']) {
    await question.fill(input);
    await question.press('Enter');
    await expect(page.getByRole('alert')).not.toBeEmpty();
    await expect(page.getByRole('region',{name:'Result',exact:true})).toBeHidden();
  }
});
