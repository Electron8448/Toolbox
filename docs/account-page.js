import { accountState, subscribeAccount, sendEmailCode, verifyEmailCode, signInWithGoogle, signOut, updateAccount } from './account.js';
import { cloudState, subscribeDocuments, syncSavedData, importDeviceEntries } from './cloud-store.js';
import { sitePath } from './routing.js';

export function accountPage(breadcrumbs) {
  return breadcrumbs('Account & settings') +
    '<header class="page-heading"><h1>Account & settings</h1><p>Sign in to keep your saved tools and study progress together across devices.</p></header>' +
    '<div class="account-layout">' +
    '<section class="panel account-signin" aria-labelledby="signin-title">' +
      '<h2 id="signin-title">Sign in or create an account</h2><p class="account-intro">Continue with Google, or receive a one-time code by email.</p>' +
      '<p class="account-setup" role="status"></p>' +
      '<button class="secondary account-google" type="button">Continue with Google</button>' +
      '<div class="account-divider">or use email</div>' +
      '<form class="account-email"><div class="field"><label for="account-email">Email address</label>' +
        '<input id="account-email" name="email" type="email" autocomplete="email" required maxlength="254"></div>' +
        '<div class="actions"><button class="primary">Send sign-in code</button></div></form>' +
      '<form class="account-code" hidden><p class="account-code-address"></p>' +
        '<div class="field"><label for="account-code">Email sign-in code</label>' +
        '<input id="account-code" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6,10}" minlength="6" maxlength="10" required></div>' +
        '<div class="actions"><button class="primary">Verify code</button><button class="secondary" type="button" data-resend>Resend code</button>' +
        '<button class="secondary" type="button" data-change-email>Use another email</button></div></form>' +
    '</section>' +
    '<section class="panel account-profile" aria-labelledby="profile-title" hidden><h2 id="profile-title">Your account</h2>' +
      '<p class="account-identity"></p><form class="account-preferences">' +
      '<div class="field"><label for="display-name">Display name</label><input id="display-name" name="displayName" autocomplete="nickname" maxlength="80"></div>' +
      '<label class="account-checkbox"><input type="checkbox" name="sync" checked> Sync saved tools and study progress</label>' +
      '<div class="actions"><button class="primary">Save settings</button><button class="secondary" type="button" data-signout>Sign out</button></div></form>' +
    '</section>' +
    '<section class="panel account-data" aria-labelledby="account-data-title"><h2 id="account-data-title">Saved data</h2>' +
      '<p>To-do lists, planners, checklists, notes, goals and habits can sync to your account. Flashcards and quiz progress are saved too.</p>' +
      '<p class="account-sync-status" role="status"></p><div class="actions account-sync-actions" hidden>' +
      '<button class="secondary" type="button" data-sync>Sync now</button>' +
      '<button class="secondary" type="button" data-import>Import this device’s saved entries</button></div>' +
      '<p class="account-import-help">Guest entries stay on this device until you choose to import them after signing in.</p>' +
    '</section></div><p class="account-message" role="status"></p><p class="account-error error" role="alert"></p>';
}

export function bindAccount() {
  const root=document.querySelector('main');
  const signin=root.querySelector('.account-signin');
  const profile=root.querySelector('.account-profile');
  const emailForm=root.querySelector('.account-email');
  const codeForm=root.querySelector('.account-code');
  const preferences=root.querySelector('.account-preferences');
  const error=root.querySelector('.account-error');
  const message=root.querySelector('.account-message');
  let pendingEmail='';
  let busy=false;
  let previousUser;
  let disposed=false;

  function refresh() {
    if (disposed) return;
    const state=accountState();
    signin.hidden=Boolean(state.user);
    profile.hidden=!state.user;
    const setup=root.querySelector('.account-setup');
    setup.textContent=!state.ready?'Loading your account…':!state.configured?'Account sign-in will be available when setup is complete.':'';
    for(const button of signin.querySelectorAll('button')) button.disabled=busy || !state.ready || !state.configured;
    if(state.user) {
      root.querySelector('.account-identity').textContent=state.user.email ?? 'Signed in';
      if (previousUser !== state.user) {
        preferences.elements.displayName.value=state.user.user_metadata?.display_name ?? state.user.user_metadata?.full_name ?? '';
        preferences.elements.sync.checked=state.user.user_metadata?.toolbox_sync !== false;
      }
    }
    previousUser=state.user;
    root.querySelector('.account-sync-actions').hidden=!state.user;
    root.querySelector('.account-sync-status').textContent=state.user ? cloudState().message : 'Saved on this device. Sign in to sync across devices.';
    if(state.error) error.textContent=state.error;
  }
  async function act(operation) {
    if(busy) return;
    busy=true;error.textContent='';message.textContent='';
    for(const button of root.querySelectorAll('.account-layout button')) button.disabled=true;
    try {await operation();}
    catch(failure) {if(!disposed)error.textContent=failure.message || 'Please try again.';}
    finally {
      busy=false;
      if(!disposed) {
        for(const button of root.querySelectorAll('.account-layout button')) button.disabled=false;
        refresh();
      }
    }
  }
  emailForm.addEventListener('submit',event=>{
    event.preventDefault();
    void act(async()=>{
      pendingEmail=emailForm.elements.email.value.trim();
      await sendEmailCode(pendingEmail);
      emailForm.hidden=true;codeForm.hidden=false;
      root.querySelector('.account-code-address').textContent='Enter the code sent to '+pendingEmail+'.';
      message.textContent='Check your email for your sign-in code.';
      codeForm.elements.code.focus();
    });
  });
  codeForm.addEventListener('submit',event=>{
    event.preventDefault();
    void act(async()=>{await verifyEmailCode(pendingEmail,codeForm.elements.code.value.trim());message.textContent='You are signed in.';});
  });
  root.querySelector('[data-resend]').addEventListener('click',()=>void act(async()=>{
    await sendEmailCode(pendingEmail);message.textContent='A new sign-in code has been sent.';
  }));
  root.querySelector('[data-change-email]').addEventListener('click',()=>{
    codeForm.hidden=true;emailForm.hidden=false;codeForm.reset();pendingEmail='';emailForm.elements.email.focus();
  });
  root.querySelector('.account-google').addEventListener('click',()=>void act(async()=>{
    await signInWithGoogle(new URL(sitePath('/account'),location.href).href);
    message.textContent='Complete sign-in in your browser, then return to Toolbox.';
  }));
  preferences.addEventListener('submit',event=>{
    event.preventDefault();
    void act(async()=>{
      await updateAccount(preferences.elements.displayName.value.trim(),preferences.elements.sync.checked);
      message.textContent='Account settings saved.';
    });
  });
  root.querySelector('[data-signout]').addEventListener('click',()=>void act(async()=>{
    await signOut();pendingEmail='';emailForm.reset();codeForm.reset();emailForm.hidden=false;codeForm.hidden=true;
    message.textContent='You are signed out. Guest entries are saved on this device.';
  }));
  root.querySelector('[data-sync]').addEventListener('click',()=>void act(()=>syncSavedData()));
  root.querySelector('[data-import]').addEventListener('click',()=>void act(async()=>{
    const count=await importDeviceEntries();
    message.textContent=count+' saved '+(count===1?'entry imported.':'entries imported.');
  }));
  const unsubscribeAccount=subscribeAccount(refresh);
  const unsubscribeSync=subscribeDocuments(refresh);
  return ()=>{disposed=true;unsubscribeAccount();unsubscribeSync();};
}
