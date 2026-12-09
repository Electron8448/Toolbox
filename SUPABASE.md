# Supabase setup for Toolbox

## Quick setup checklist

1. Create your project at [Supabase Dashboard](https://supabase.com/dashboard).
2. Add the public project URL and publishable key to the configuration file below.
3. Run [supabase/schema.sql](supabase/schema.sql) in your project's SQL Editor.
4. Connect Resend for email delivery using the instructions below.
5. Set the email templates to display the code, enable Google if wanted, and add redirect URLs.
6. Rebuild and publish, then complete the verification checklist at the end.

## Connect Resend for sign-in emails

Supabase creates and verifies the random code; Resend delivers the email. Use SMTP for this integration. No Resend client library or separate email endpoint is needed in Toolbox.

1. Open [Resend Domains](https://resend.com/domains), add a domain you own, and enter the DNS records Resend supplies at your DNS provider. Wait until Resend reports it verified. Use your own verified domain for the sender address.
2. Create a key at [Resend API Keys](https://resend.com/api-keys). Keep it private.
3. In [Supabase Dashboard](https://supabase.com/dashboard), select the project → Authentication → Email (under Notifications) → SMTP Settings. Enable custom SMTP.
4. Enter these values and save:

| Setting | Value |
| --- | --- |
| Sender email | An address on your verified domain, e.g. accounts@your-domain.com |
| Sender name | Toolbox |
| Host | smtp.resend.com |
| Port | 465 |
| Username | resend |
| Password | Your Resend API key |

Follow [Resend's official Supabase SMTP guide](https://resend.com/docs/send-with-supabase-smtp) if dashboard labels change. A [native integration](https://supabase.com/partners/catalog/resend) is also available; use either the integration or manual SMTP configuration.

The Resend API key belongs only in Supabase's SMTP password field. Never put it in supabase-config.js, GitHub Pages, source code, or a commit. Google secrets likewise stay in the Supabase provider settings. Only the Supabase URL and publishable key belong in Toolbox.

After saving SMTP settings, update the code templates in the Email codes section. Open Toolbox → menu → Account & settings, enter your address and request a code. Check [Resend Emails](https://resend.com/emails) for delivery status and Supabase Authentication logs for authentication errors. Enter the most recently received code in Toolbox.

## Finding Account & settings

Open the hamburger menu at the top left. Account & settings appears directly below Home, above Categories. The Guest/account summary at the bottom is intentionally unclickable.

Direct local link: [Account & settings](http://127.0.0.1:3000/account). Published link after deploying this build: [Toolbox account](https://electron8448.github.io/Toolbox/account/).

If the link is missing, refresh with Ctrl+Shift+R and confirm you are running the updated project. A previous installed desktop app needs the new installer or a published update. A GitHub Pages site needs the regenerated docs/dist build deployed; editing src alone does not update the published site. The link remains visible even when keys are blank.

## Troubleshooting email and sync

| Symptom | Check |
| --- | --- |
| Sign-in buttons disabled | Add both public configuration values and rebuild the deployed copy. |
| Email contains a link instead of a code | Include {{ .Token }} in Magic Link and the relevant signup email template. |
| No email arrives | Verify the sender domain, SMTP password, spam folder and Resend delivery logs. Check Supabase rate limits before requesting again. |
| Code rejected | Use the latest code, check its expiry in Supabase, and keep the same email address. |
| Google redirect rejected | Match the Supabase redirect allow list and Google's callback exactly. |
| Login succeeds but sync fails | Run schema.sql; check table policies and the account page's sync status. |
| Only team members receive email | Confirm custom SMTP is saved; Supabase's default sender restricts recipients. |

See [Supabase SMTP documentation](https://supabase.com/docs/guides/auth/auth-smtp) and [authentication rate limits](https://supabase.com/docs/guides/auth/rate-limits). Avoid repeatedly requesting codes while investigating a delivery error.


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
