import {test,expect,login} from './account-fixture.js';

const todo='/productivity/planning/to-do-list';
const todoCollection='records:'+todo;

test('sidebar opens account settings and displays a read-only account summary', async ({page})=>{
  await page.goto('/');
  await page.getByRole('button',{name:'Open menu'}).click();
  const sidebar=page.getByRole('dialog',{name:'Navigation'});
  await expect(sidebar.locator('nav > a').nth(1)).toHaveText('Account & settings');
  const accountBounds=await sidebar.getByRole('link',{name:'Account & settings',exact:true}).boundingBox();
  const categoriesBounds=await sidebar.locator('.nav-label').boundingBox();
  expect(accountBounds.y).toBeLessThan(categoriesBounds.y);
  const summary=sidebar.getByRole('region',{name:'Current account'});
  await expect(summary).toContainText('Guest');
  await expect(summary.locator('a,button,[tabindex]')).toHaveCount(0);
  await sidebar.getByRole('link',{name:'Account & settings',exact:true}).click();
  await expect(page).toHaveURL('/account');
  await expect(page.getByRole('heading',{name:'Account & settings',level:1})).toBeVisible();
  await expect(page.getByRole('button',{name:'Continue with Google'})).toBeDisabled();
  await expect(page.locator('.account-setup')).toContainText('setup is complete');
});

test('email code flow supports errors, resend, profile settings and sign-out', async ({page,cloud})=>{
  await page.goto('/account');
  await page.getByRole('textbox',{name:'Email address',exact:true}).fill('alpha@example.com');
  await page.getByRole('button',{name:'Send sign-in code',exact:true}).click();
  expect(cloud.sent).toEqual(['alpha@example.com']);
  await page.getByRole('textbox',{name:'Email sign-in code',exact:true}).fill('000000');
  await page.getByRole('button',{name:'Verify code',exact:true}).click();
  await expect(page.getByRole('alert')).toContainText('Invalid or expired');
  await page.getByRole('button',{name:'Resend code',exact:true}).click();
  expect(cloud.sent).toHaveLength(2);
  await page.getByRole('textbox',{name:'Email sign-in code',exact:true}).fill('123456');
  await page.getByRole('button',{name:'Verify code',exact:true}).click();
  await expect(page.locator('.account-profile')).toBeVisible();
  await page.getByRole('textbox',{name:'Display name'}).fill('My Toolbox name');
  await page.getByRole('button',{name:'Save settings'}).click();
  await expect(page.locator('.account-message')).toContainText('settings saved');
  await page.getByRole('button',{name:'Open menu'}).click();
  await expect(page.getByRole('region',{name:'Current account'})).toContainText('My Toolbox name');
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Sign out',exact:true}).click();
  await expect(page.locator('.account-profile')).toBeHidden();
  await expect(page.locator('#account-name')).toHaveText('Guest');
});

test('guest entries are imported explicitly and saved accounts remain isolated', async ({page,cloud})=>{
  await page.goto(todo);
  await page.getByRole('textbox',{name:'Title',exact:true}).fill('Guest task');
  await page.getByRole('button',{name:'Add entry'}).click();
  await login(page);
  await page.goto(todo);
  await expect(page.locator('.record-list li')).toHaveCount(0);
  await page.goto('/account');
  await page.getByRole('button',{name:'Import this device’s saved entries'}).click();
  await expect(page.locator('.account-message')).toContainText('1 saved entry imported');
  await page.goto(todo);
  await expect(page.locator('.record-list')).toContainText('Guest task');
  await expect.poll(()=>[...cloud.rows.values()].filter(row=>row.collection===todoCollection && !row.deleted).length).toBe(1);
  await page.goto('/account');
  await page.getByRole('button',{name:'Sign out',exact:true}).click();
  await login(page,'beta@example.com');
  await page.goto(todo);
  await expect(page.locator('.record-list li')).toHaveCount(0);
  await page.goto('/account');
  await page.getByRole('button',{name:'Sign out',exact:true}).click();
  await login(page);
  await page.goto(todo);
  await expect(page.locator('.record-list')).toContainText('Guest task');
});

test('saved records sync edits and tombstones and retry after an upload failure', async ({page,cloud})=>{
  await login(page);
  await page.goto(todo);
  cloud.failWrites=true;
  await page.getByRole('textbox',{name:'Title',exact:true}).fill('Keep my task');
  await page.getByRole('button',{name:'Add entry'}).click();
  await expect(page.locator('.record-list')).toContainText('Keep my task');
  await page.goto('/account');
  await expect(page.locator('.account-sync-status')).toContainText('sync needs attention');
  cloud.failWrites=false;
  await page.getByRole('button',{name:'Sync now',exact:true}).click();
  await expect.poll(()=>[...cloud.rows.values()].some(row=>row.data.text==='Keep my task')).toBe(true);
  await page.goto(todo);
  await page.getByRole('button',{name:'Mark complete',exact:true}).click();
  await expect.poll(()=>[...cloud.rows.values()].some(row=>row.data.done)).toBe(true);
  await page.getByRole('button',{name:'Delete',exact:true}).click();
  await expect.poll(()=>[...cloud.rows.values()].some(row=>row.deleted)).toBe(true);
  await page.reload();
  await expect(page.locator('.record-list li')).toHaveCount(0);
});

test('Google sign-in uses PKCE and exchanges the callback code', async ({page,cloud})=>{
  await page.route('**/auth/v1/authorize?**',route=>route.fulfill({contentType:'text/html',body:'<h1>Google provider test</h1>'}));
  await page.goto('/account');
  await page.getByRole('button',{name:'Continue with Google'}).click();
  await expect(page).toHaveURL(/auth\/v1\/authorize/);
  const url=new URL(page.url());
  expect(url.searchParams.get('provider')).toBe('google');
  expect(url.searchParams.get('redirect_to')).toBe('http://127.0.0.1:3195/account');
  expect(url.searchParams.get('code_challenge')).toBeTruthy();
  await page.goto('http://127.0.0.1:3195/account?code=mock-auth-code');
  await expect(page.locator('.account-profile')).toBeVisible();
  expect(cloud.oauthExchange).toBe(true);
});

test('quiz answers and flashcard progress survive re-opening the tool', async ({page})=>{
  await page.goto('/education-study/study-helpers/quiz-generator');
  await page.getByRole('textbox',{name:'One question | answer pair per line'}).fill('Capital of France? | Paris');
  await page.getByRole('button',{name:'Run tool'}).click();
  const answer=page.getByRole('region',{name:'Result',exact:true}).getByRole('textbox');
  await answer.fill('Paris');
  await page.getByRole('button',{name:'Check answers'}).click();
  await expect(page.getByRole('status').filter({hasText:'1 / 1 correct'})).toBeVisible();
  await page.reload();
  await page.getByRole('textbox',{name:'One question | answer pair per line'}).fill('Capital of France? | Paris');
  await page.getByRole('button',{name:'Run tool'}).click();
  await expect(answer).toHaveValue('Paris');
});

test('flashcards save reveal state and account sync can be paused and resumed', async ({page,cloud})=>{
  await login(page);
  await page.getByRole('checkbox',{name:'Sync saved tools and study progress'}).uncheck();
  await page.getByRole('button',{name:'Save settings'}).click();
  await expect(page.locator('.account-sync-status')).toContainText('Sync paused');
  await page.goto('/education-study/study-helpers/flashcard-maker');
  await page.getByRole('textbox',{name:'One question | answer pair per line'}).fill('Capital of France? | Paris');
  await page.getByRole('button',{name:'Run tool'}).click();
  const card=page.getByRole('region',{name:'Result',exact:true}).locator('details');
  await card.locator('summary').click();
  await expect(card).toHaveAttribute('open','');
  await page.goto('/account');
  await page.getByRole('checkbox',{name:'Sync saved tools and study progress'}).check();
  await page.getByRole('button',{name:'Save settings'}).click();
  await expect.poll(()=>[...cloud.rows.values()].some(row=>row.collection==='progress' && row.data.open)).toBe(true);
  await page.goto('/education-study/study-helpers/flashcard-maker');
  await page.getByRole('textbox',{name:'One question | answer pair per line'}).fill('Capital of France? | Paris');
  await page.getByRole('button',{name:'Run tool'}).click();
  await expect(card).toHaveAttribute('open','');
});

test('account settings and sidebar summary fit on a narrow phone screen', async ({page})=>{
  await page.setViewportSize({width:390,height:700});
  await page.goto('/account');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByRole('button',{name:'Open menu'}).click();
  await expect(page.getByRole('region',{name:'Current account'})).toBeInViewport();
  await page.getByRole('dialog',{name:'Navigation'}).getByRole('link',{name:'Account & settings'}).click();
  await expect(page.getByRole('dialog',{name:'Navigation'})).toBeHidden();
});
