# RAJSCALPER88 for Android

Development build. React Native, Expo SDK 54, Expo Router, NativeWind, Zustand, React Query and Supabase. One Android package uses the signed-in database role to select the user or admin tabs. All groups are broadcast-only. Comments are attached to posts.

## Run the app

Use Node 22, JDK 17 and an Android device or emulator. Run the following inside the project directory.

```sh
npm ci
npm run check
npm test
npm run bundle
npx expo run:android
```

Android requires both Supabase public environment variables. Restart Metro after creating .env. Use Supabase email and password with email confirmation. Android push also requires EXPO_PUBLIC_EAS_PROJECT_ID and GOOGLE_SERVICES_JSON for com.rajscalper88.android.

## Set up staging

1. Create a dedicated staging Supabase project. Configure email confirmation, the confirmation landing URL and SMTP delivery before launch. Never put private credentials in EXPO_PUBLIC variables.
2. Install the Supabase CLI. Run supabase login and supabase link --project-ref PROJECT_REF. Review supabase db push --dry-run then run supabase db push --include-seed on the empty staging project. The migrations expect Supabase Auth and Storage. Review the existing plan mappings after migration. Re-running the seed does not recreate groups after an admin renames them.
3. Copy .env.example to .env. Supply the project URL and publishable key. Register and verify the first operator by email. Check the Auth user UUID in the project console. In the SQL editor, promote only that verified account using the following statement with its UUID substituted.

```sql
update public.roles set role='ADMIN' where user_id='VERIFIED_USER_UUID' returning user_id,role;
```

4. Create a group and publish one or more offers in Plans Setup. Enter the final payable price in rupees and the exact number of days.
5. Test with a separate member. Pay outside the app, enter the exact amount and transaction date, submit proof and inspect the pending record. In Dashboard, compare the reference with actual bank credit before approval. Same-tier renewals append time. Changing tier immediately replaces the previous term. A lifetime term requires explicit revocation before replacement.
6. Test private groups with an eligible, expired and disabled account. Verify signed proof access, notification delivery, account switching, expiry, rejection and renewal on a physical device. Pull to refresh after changes. The database enforces term expiry on each new request.

## Notifications and reminders

Android uses native FCM tokens via Expo Notifications. Build with google-services.json or GOOGLE_SERVICES_JSON. In Supabase Edge Function secrets set FIREBASE_SERVICE_ACCOUNT to a dedicated Firebase messaging sender JSON for rajscalper88. Keep both server-side. Deploy dispatch with the Supabase CLI. The function verifies the x-dispatch-secret header before claiming jobs.

Enable Cron, Vault and pg_net on staging. Set dispatch_url in Vault to the HTTPS dispatch endpoint on your Supabase project. The migration generates dispatch_secret inside Vault. Run supabase/schedule.sql once. Confirm push-delivery succeeds in cron.job_run_details. Run `select public.queue_dispatch(true)` in the SQL editor and check the corresponding net._http_response row for HTTP 200. This checks sender authentication without delivering any messages. Use Profile to register a phone. Delivery jobs retry transient failures with a five-minute lease. FCM acceptance is recorded per device. Acceptance does not establish delivery. Check push taps with the app closed and in the foreground.

## Android releases

Run npx eas-cli login and npx eas-cli init. Persist the assigned project ID in the Expo configuration. Configure public Supabase variables in the intended EAS environments and verify package ownership for com.rajscalper88.android. Provision signing credentials through EAS before running CI.

```sh
npx eas-cli build --platform android --profile preview
npx eas-cli build --platform android --profile production
```

Install preview APKs only on test devices. Use the signed production AAB for Play internal testing. Local Expo prebuild signing defaults are development credentials. Do not publish a debug-signed artifact. The manual GitHub Actions build requires EXPO_TOKEN in an environment named preview or production. Require approval for production. Never commit .env, proof files, key stores or FCM credentials.

## Verification and remaining work

The local Node test starts PGlite with minimal Auth and Storage fixtures. It exercises real SQL policies and transactions. It does not simulate Supabase REST, JWT issuance, image decoding, network races or Android. Run staging integration and device tests before accepting any payments.

- Core flows include email and password sign-in, database role checks, post and signal publishing, group targeting, reactions, flat comments, manual approval, subscriptions, server analytics and notifications.
- Optional email recovery, full media moderation, per-device receipts and advanced alert presentation need further work.
- Feed, payment history and admin directory use 50-row pages. The admin directory applies search and filters before pagination. Run all migrations before updating the app. Feed search filters loaded pages. Verify image content server-side and rate limits before production. Do not use real customer data until hosted policies, backups, privacy, billing, release and distribution requirements are reviewed.
- For rollback, keep a database backup before each migration. Restore to staging first and verify payment history. Release a tested forward fix or restore the prior app build with a compatible schema. Avoid resetting a live database.

## Version 0.2 member access

First launch opens guided setup. Completing or skipping the tour takes members to email sign-in or registration.

For a standalone responsive design preview, open web/index.html in a browser. It runs without external services. Select Get started to try the three-step wizard or use Explore demo workspace. Practice verification accepts any 10 digits followed by 246810, only in the isolated demo. The web preview does not create accounts, send SMS or access the backend.

## Android 0.4

Only verified sessions can open dashboards. Assign the first administrator by verified Auth UUID in the database. Configure payment details, plans and group mappings before taking payments. Pending payments alert administrators. The Android app has no practice login or role switch.


## Group subscriptions in Android 0.7

Apply 20261219045437_group_subscriptions.sql before installing version 9. Upgrade all clients together. Earlier group price writes and direct plan grants are disabled.

- Open Manage groups to create or update a profile and its optional private image. Deactivation pauses access without altering dates. Existing free community links stay free. New groups are private.
- Under Plans Setup select a group or assign an old unassigned plan. Check price and validity before saving. A period suggests a day count, which is editable. Monthly, quarterly, half-yearly and yearly initially use 30, 90, 180 and 365 days. A custom plan requires explicit days. Pausing an offer stops new purchases.
- Each save creates an option snapshot. Pending payments reference the old option, including group, amount, title and duration. Old bundle subscriptions continue to use their original mappings. The previous group-level price columns remain archival.
- Members choose Groups → View plans, follow the external payment instructions and submit proof. Check the actual bank transaction before approving in Payments. Approval starts access immediately or appends it to the last paid term for this group. Rejection requires a reason.
- Group broadcasts use the union of eligible members. Device dispatch rechecks eligibility at claim time. A tap loads the post under the current session's access rules. Delivery jobs expire after one day.

## Android 0.8.0

- Apply the device_registration_status migration before testing Profile. The authenticated RPC checks only the calling account's registration for the supplied device token.
- Production uses the Android Site URL `rajscalper88:///verify`. Allow exactly `rajscalper88:///verify`, `rajscalper88:///reset` and `rajscalper88:///oauth` in Supabase Auth. Keep confirmation enabled and use the Supabase ConfirmationURL in confirmation and recovery templates. Open the latest email on the same device that initiated PKCE. Starting a second request replaces the pending verifier.
- For Google, configure the web OAuth client in Google Cloud with `https://xxjmagyyluwbiyisrrjx.supabase.co/auth/v1/callback` as its authorized redirect. Store the client ID and secret only in the Supabase Google provider settings. The app checks provider availability when the login screen mounts.
- For development set EXPO_PUBLIC_APP_ENV=development and supply a separate Supabase project URL and publishable key at build time. Use the same three routes with scheme `rajscalper88-dev` in that project only. Rebuild native Android after changing schemes. Production is the default.
- Test on Android with a fresh test mailbox. Sign up, open the latest email on that phone, check Email verified and dashboard, sign out, sign back in, then request recovery. Reusing an expired link should show an error. Never share the confirmation URL.
- A fresh install shows five setup steps. Existing signed-in sessions skip setup. Skipping the notification prompt leaves manual registration available in Profile. Remember me off keeps the session in process memory.
- For Android acceptance testing, use a separate test device for first launch. Check both themes, keyboard visibility, Back, skipping, permission denial, email confirmation, password recovery, editing a profile, renewal navigation, alert status and sign-out. The automated form tests use simulated platform and authentication responses.
