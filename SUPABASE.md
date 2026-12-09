# Supabase setup for Toolbox

## Add your public project values

Edit src/supabase-config.js in each project you publish:

- Website source at C:/Users/bradl/Documents/Toolbox/src/supabase-config.js
- Desktop source at C:/Users/bradl/Documents/Toolbox-MSI/src/supabase-config.js

Set url to your Supabase Project URL, such as https://YOUR-PROJECT.supabase.co. Set publishableKey to the project's publishable key (sb_publishable_...) or its legacy anon key. You can find these under your project's Connect dialog or Settings → API Keys.

These values are public browser configuration. Never put a secret key, service_role key, database password or Google client secret in this file.

Use the same Supabase project for the website and desktop app to share saved entries. Sessions stay separate on each device.

## Create the database table

Open your project's SQL Editor and run supabase/schema.sql. It creates toolbox_documents with row-level security. Signed-in users can select, insert and update only rows whose user_id equals their authenticated user ID. Anonymous requests have no access. Deleted entries are kept as tombstones so an older device cannot bring them back.

Run this script before enabling sign-in. Without the table or policies, sign-in can work but saved data cannot sync.

## Email codes

In Authentication → Sign In / Providers, enable Email. Toolbox uses signInWithOtp and verifyOtp with type email. New users get an account when they verify their first code.

Under Authentication → Email Templates, change the Magic Link template to show the token directly. For example:

    <h2>Your Toolbox sign-in code</h2>
    <p>Enter this code in Toolbox:</p>
    <p><strong>{{ .Token }}</strong></p>

Also use the token in the Confirm signup template if your project uses that template for first-time sign-in. Toolbox accepts numeric codes of six to ten digits.

Use Supabase's SMTP settings for an email provider that can deliver to your intended users. Supabase's built-in email sender has recipient and rate limits. Test with your own email after configuring delivery. Code expiration and sending limits are controlled in Supabase.

## Google sign-in

Create an OAuth web client in Google Cloud and enable Google in Supabase Authentication → Sign In / Providers. Put the Google Client ID and Client Secret in the Supabase provider settings.

Google's authorised redirect URI must be the callback shown by Supabase, normally:

    https://YOUR-PROJECT.supabase.co/auth/v1/callback

The Google client secret stays in Supabase.

## Redirect URLs

In Authentication → URL Configuration, use your published website root as the Site URL, for example https://electron8448.github.io/Toolbox/.

Add these Redirect URLs for the deployments you use:

    https://electron8448.github.io/Toolbox/account/
    http://127.0.0.1:3000/account
    http://localhost:3000/account
    http://127.0.0.1:*/desktop-auth/callback**

Replace the published URL if your repository, domain or base path changes. The last pattern supports the desktop backend's dynamically chosen loopback port and one-time callback state.

The website uses PKCE and returns to Account & settings. The desktop app opens Google in the system browser, receives a one-time code through its loopback callback and exchanges it inside the app. It does not expose session tokens to the external browser callback.

## Build and publish after adding your values

For GitHub Pages, run:

    npm run build:pages -- --docs

Commit and publish the updated docs folder along with the source. If your deployment uses dist, run npm run build:pages instead.

For the Windows app, run npm run make:msi from Toolbox-MSI. Publish the new MSI and generated .sha256 file in the matching GitHub release so existing installations can update. Config changes must be included in the website build and in a new desktop MSI.

The Supabase client is bundled locally in src/vendor/supabase.mjs. Rebuild it with npm run build:auth after changing the pinned Supabase library version. Regular Pages builds use this checked-in bundle.

## Saved data and account settings

The sidebar has an Account & settings link. The account summary at its bottom is read-only.

Account settings include a display name, sync preference, manual sync, device-entry import and sign-out. Signing out of Toolbox signs out this device.

To-do lists, daily and weekly planners, checklists, simple notes, goals and habits sync as separate documents. Quiz answers and revealed flashcards save study progress. The progressStore(id) API in src/cloud-store.js can also store a game's JSON progress when a game is integrated.

Guest data stays local. It is never automatically attached to an account. Use Import this device’s saved entries to copy guest productivity entries into the signed-in account. Guest entries stay available after sign-out.

Each signed-in account has a separate local cache. Offline edits remain in that cache and retry after reconnecting. Distinct records from multiple devices merge independently. If two devices edit the same record, the last successful upload wins. Deletions use tombstones.

Code editor projects and uploaded files continue to use their existing device storage. This integration syncs saved productivity entries and study progress.

## Verification

Run npm test for the browser suite. Account tests use the real bundled Supabase client against mocked Auth and REST responses. They cover email codes, Google PKCE redirects, settings, account isolation, guest import, offline retry and study progress. The SQL policies and real delivery must also be checked in your Supabase project.

After adding your keys and schema, sign in as account A and save a task. Sign out, sign in as account B and confirm A's task is absent. Sign in as A on a second device and confirm the task loads. Test Google and email delivery separately.

No Supabase project has been connected by this change. Live email delivery, Google login and cross-device database access require your project configuration.

## Official reference

- [Passwordless email](https://supabase.com/docs/guides/auth/auth-email-passwordless)
- [Google sign-in](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)
- [Redirect URL patterns](https://supabase.com/docs/guides/auth/redirect-urls)
- [Row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security)
