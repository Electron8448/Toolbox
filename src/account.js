import { supabaseConfig } from './supabase-config.js';

const listeners = new Set();
let client;
let initialization;
let state = {ready:false, configured:false, user:null, error:''};

export function accountState() { return state; }
export function subscribeAccount(listener) {
  listeners.add(listener);
  listener(state);
  return () => listeners.delete(listener);
}
function publish(update) {
  state = {...state,...update};
  for (const listener of listeners) listener(state);
}

export function initializeAccount() {
  if (initialization) return initialization;
  initialization = (async () => {
    if (!supabaseConfig.url || !supabaseConfig.publishableKey) {
      publish({ready:true});
      return;
    }
    try {
      const url = new URL(supabaseConfig.url);
      if (url.protocol !== 'https:') throw new Error('The Supabase project URL must use HTTPS.');
      if (supabaseConfig.publishableKey.startsWith('sb_secret_')) throw new Error('Use a Supabase publishable key in the browser configuration.');
      try {
        const payload = JSON.parse(atob(supabaseConfig.publishableKey.split('.')[1]));
        if (payload.role === 'service_role') throw new Error('A service_role key must never be used in browser configuration.');
      } catch (error) {
        if (error.message.includes('service_role')) throw error;
      }
      const {createClient} = await import('./vendor/supabase.mjs');
      client = createClient(url.href, supabaseConfig.publishableKey, {
        auth:{persistSession:true, autoRefreshToken:true, flowType:'pkce', detectSessionInUrl:true,
          storageKey:'toolbox:account:' + url.host}
      });
      publish({configured:true});
      client.auth.onAuthStateChange((_event, session) => publish({user:session?.user ?? null,error:''}));
      const {data,error} = await client.auth.getSession();
      if (error) throw error;
      publish({ready:true, configured:true, user:data.session?.user ?? null});
      if (window.toolboxDesktop) {
        window.toolboxDesktop.onAuthResult(async result => {
          try {
            if (result.error) throw new Error(result.error);
            const {error} = await client.auth.exchangeCodeForSession(result.code);
            if (error) throw error;
            publish({error:''});
          } catch (error) {publish({error:error.message});}
        });
      }
    } catch (error) {publish({ready:true, error:error.message});}
  })();
  return initialization;
}

export async function accountClient() {
  await initializeAccount();
  if (!client || !state.configured) throw new Error('Account sign-in is being set up. Please try again later.');
  return client;
}
export async function sendEmailCode(email) {
  const api=await accountClient();
  const {error}=await api.auth.signInWithOtp({email, options:{shouldCreateUser:true}});
  if (error) throw error;
}
export async function verifyEmailCode(email, token) {
  const api=await accountClient();
  const {error}=await api.auth.verifyOtp({email,token,type:'email'});
  if (error) throw error;
}
export async function signInWithGoogle(redirectTo) {
  const api=await accountClient();
  const desktop=window.toolboxDesktop;
  const callback=desktop ? await desktop.prepareOAuth() : redirectTo;
  const {data,error}=await api.auth.signInWithOAuth({
    provider:'google', options:{redirectTo:callback, skipBrowserRedirect:Boolean(desktop)}
  });
  if (error) throw error;
  if (desktop) await desktop.openOAuth(data.url);
}
export async function updateAccount(displayName, syncEnabled) {
  const api=await accountClient();
  const {error}=await api.auth.updateUser({data:{display_name:displayName, toolbox_sync:syncEnabled}});
  if (error) throw error;
}
export async function signOut() {
  const api=await accountClient();
  const {error}=await api.auth.signOut({scope:'local'});
  if (error) throw error;
}
