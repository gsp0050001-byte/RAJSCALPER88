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

4. Sign in again. Use Plans Setup to set group mappings, names, benefits and prices in rupees. A duration of zero means lifetime. Disable obsolete price options to preserve historical purchases. Configure the UPI ID, QR and bank details under Settings. Confirm the QR recipient independently.
5. Test with a separate member. Pay outside the app, enter the exact amount and transaction date, submit proof and inspect the pending record. In Dashboard, compare the reference with actual bank credit before approval. Same-tier renewals append time. Changing tier immediately replaces the previous term. A lifetime term requires explicit revocation before replacement.
6. Test private groups with an eligible, expired and disabled account. Verify signed proof access, notification delivery, account switching, expiry, rejection and renewal on a physical device. Pull to refresh after changes. The database enforces term expiry on each new request.

## Notifications and reminders

Members register directly with email and password. Configure the EAS project and Android FCM v1 credentials, including a GOOGLE_SERVICES_JSON file environment variable for native builds. Enable Expo push access-token security. Store EXPO_ACCESS_TOKEN and a random high-entropy DISPATCH_SECRET in Supabase Edge Function secrets. Deploy with supabase functions deploy dispatch. The dispatcher uses the x-dispatch-secret header in place of user JWTs. Never embed that value in the app.

Enable Cron, Vault and pg_net on staging. Create Vault secrets dispatch_url (the full HTTPS URL of the deployed dispatch function) and dispatch_secret (same value as DISPATCH_SECRET). Run supabase/schedule.sql once. Confirm scheduled jobs succeed. Use Profile to register a phone. Delivery jobs retry transient failures with a five-minute lease. A push ticket indicates acceptance only. The dispatcher checks receipts after 15 minutes and skips recorded device tickets on retry. Validate receipts on staging before rollout.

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
- Feed, payment history and admin directory use 50-row pages. The admin directory applies search and filters before pagination. Deploy migration 20261218000800 before updating the app. Feed search filters loaded pages. Verify image content server-side and rate limits before production. Do not use real customer data until hosted policies, backups, privacy, billing, release and distribution requirements are reviewed.
- For rollback, keep a database backup before each migration. Restore to staging first and verify payment history. Release a tested forward fix or restore the prior app build with a compatible schema. Avoid resetting a live database.

## Version 0.2 member access

The native launch mark leads into separate login and registration forms. Start guided setup to choose a trading style and theme, then browse the live group catalog after login. These choices never grant paid access. Configured builds use Supabase email confirmation. The profile trigger imports only a display name from signup metadata. Apply all migrations in timestamp order.

For a standalone responsive design preview, open web/index.html in a browser. It runs without external services. Select Get started to try the three-step wizard or use Explore demo workspace. Practice verification accepts any 10 digits followed by 246810, only in the isolated demo. The web preview does not create accounts, send SMS or access the backend.

## Android 0.4

Only verified sessions can open dashboards. Assign the first administrator by verified Auth UUID in the database. Configure payment details, plans and group mappings before taking payments. Pending payments alert administrators. The Android app has no practice login or role switch.

## Group management in Android 0.6

Admins can open **Manage groups** on Dashboard or Settings. Create a group, enter prices in rupees and set its visibility. The discount price is the final amount. Leave it blank for no offer. Existing groups keep an unpublished price until it is set. Plan checkout amounts, transaction records and subscription terms are independent of group display prices.

Link the group to the intended plans in **Plans Setup → Included groups**. A new group starts with no access mappings. Deactivation pauses access and broadcasts while preserving mappings. Turning off listing hides an active group from nonmembers. An inactive unused group can be deleted only when no linked records reference it.

**New broadcast → Groups** uses the same catalog. Counts are eligible enabled accounts per group. A person eligible through several target groups receives one feed item and one inbox entry when notifications are enabled. Realtime refreshes the catalog on changes, with a 20-second polling fallback for active screens. Updates from stale editors are rejected.

Apply the group_catalog migration before distributing 0.6. Use 0.6 for group creation because earlier clients do not supply the required original price.
