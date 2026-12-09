import { test as base, expect } from '@playwright/test';

const users = new Map([
  ['alpha@example.com','11111111-1111-4111-8111-111111111111'],
  ['beta@example.com','22222222-2222-4222-8222-222222222222']
]);
function jwt(user) {
  const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
  return encode({alg:'HS256',typ:'JWT'})+'.'+encode({sub:user.id,aud:'authenticated',role:'authenticated',exp:Math.floor(Date.now()/1000)+3600})+'.test';
}
function user(email) {
  return {id:users.get(email),aud:'authenticated',role:'authenticated',email,
    user_metadata:{display_name:email.split('@')[0]},app_metadata:{provider:'email',providers:['email']},
    created_at:new Date().toISOString(),email_confirmed_at:new Date().toISOString()};
}
function session(profile) {
  return {access_token:jwt(profile),refresh_token:'refresh-'+profile.id,expires_in:3600,
    expires_at:Math.floor(Date.now()/1000)+3600,token_type:'bearer',user:profile};
}

export const test=base.extend({
  cloud:async ({page},use)=>{
    const profiles=new Map([...users.keys()].map(email=>[email,user(email)]));
    const state={rows:new Map(),sent:[],verified:[],email:'alpha@example.com',failWrites:false,oauthExchange:false};
    await page.route('**/supabase-config.js',route=>route.fulfill({
      contentType:'text/javascript',
      body:"export const supabaseConfig={url:'https://toolbox-test.supabase.co',publishableKey:'sb_publishable_test'};"
    }));
    await page.route('https://toolbox-test.supabase.co/**',async route=>{
      const request=route.request();
      const url=new URL(request.url());
      const body=request.postDataJSON();
      const auth=request.headers().authorization;
      let id;
      try {id=JSON.parse(Buffer.from(auth.split('.')[1],'base64url').toString()).sub;}catch{}
      if(url.pathname==='/auth/v1/otp') {
        state.email=body.email;state.sent.push(body.email);
        return route.fulfill({json:{}});
      }
      if(url.pathname==='/auth/v1/verify') {
        state.verified.push(body);
        if(body.token!=='123456')return route.fulfill({status:400,json:{message:'Invalid or expired code',code:'otp_expired'}});
        return route.fulfill({json:session(profiles.get(body.email))});
      }
      if(url.pathname==='/auth/v1/token') {
        state.oauthExchange=Boolean(body.auth_code && body.code_verifier);
        return route.fulfill({json:session(profiles.get(state.email))});
      }
      if(url.pathname==='/auth/v1/logout')return route.fulfill({status:204});
      if(url.pathname==='/auth/v1/user') {
        const profile=[...profiles.values()].find(profile=>profile.id===id);
        if(!profile)return route.fulfill({status:401,json:{message:'Not signed in'}});
        if(request.method()==='PUT')profile.user_metadata={...profile.user_metadata,...body.data};
        return route.fulfill({json:profile});
      }
      if(url.pathname==='/rest/v1/toolbox_documents') {
        if(!id)return route.fulfill({status:401,json:{message:'Not signed in'}});
        if(request.method()==='POST') {
          if(state.failWrites)return route.fulfill({status:400,json:{message:'Temporary sync failure'}});
          for(const row of body) {
            if(row.user_id!==id)return route.fulfill({status:403,json:{message:'Owner mismatch'}});
            state.rows.set(row.user_id+'|'+row.collection+'|'+row.id,{...row,updated_at:new Date().toISOString()});
          }
          return route.fulfill({status:201,json:[]});
        }
        const collection=url.searchParams.get('collection')?.slice(3);
        const owner=url.searchParams.get('user_id')?.slice(3);
        return route.fulfill({json:[...state.rows.values()].filter(row=>row.user_id===id && owner===id && row.collection===collection)});
      }
      return route.fulfill({status:404,json:{message:'Unmocked endpoint'}});
    });
    await use(state);
  }
});

export async function login(page,email='alpha@example.com') {
  await page.goto('/account');
  await page.getByRole('textbox',{name:'Email address',exact:true}).fill(email);
  await page.getByRole('button',{name:'Send sign-in code',exact:true}).click();
  await page.getByRole('textbox',{name:'Email sign-in code',exact:true}).fill('123456');
  await page.getByRole('button',{name:'Verify code',exact:true}).click();
  await expect(page.locator('.account-profile')).toBeVisible();
}
export {expect};
