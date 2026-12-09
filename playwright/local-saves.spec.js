import {test,expect} from '@playwright/test';
const todo='/productivity/planning/to-do-list';
test('saved tools preserve old local entries and edits after reload',async({page})=>{
 await page.goto('/');
 await page.evaluate(path=>localStorage.setItem('toolbox:records:'+path,JSON.stringify([{id:'existing',text:'Existing task',done:false}])),todo);
 await page.goto(todo);
 await expect(page.locator('.record-list')).toContainText('Existing task');
 await page.getByRole('textbox',{name:'Title',exact:true}).fill('New local task');
 await page.getByRole('button',{name:'Add entry'}).click();
 await page.reload();
 await expect(page.locator('.record-list li')).toHaveCount(2);
 await page.locator('.record-list li').filter({hasText:'Existing task'}).getByRole('button',{name:'Mark complete',exact:true}).click();
 await page.reload();
 await expect(page.locator('.record-list li').filter({hasText:'Existing task'}).getByRole('button',{name:'Mark incomplete',exact:true})).toBeVisible();
 await page.locator('.record-list li').filter({hasText:'New local task'}).getByRole('button',{name:'Delete',exact:true}).click();
 await page.reload();await expect(page.locator('.record-list li')).toHaveCount(1);
});
test('account navigation, routes and client assets have been removed',async({page,request})=>{
 await page.goto('/');await page.getByRole('button',{name:'Open menu'}).click();
 await expect(page.locator('a[href*="account"],.sidebar-account')).toHaveCount(0);
 for(const path of ['/account','/account.js','/account-page.js','/cloud-store.js','/supabase-config.js','/vendor/supabase.mjs'])expect((await request.get(path)).status()).toBe(404);
});
