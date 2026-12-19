# Android image checks

Run `npm run check`, `npm run lint` and `npm test`. Apply the private_group_media migration after group_subscriptions. The charts bucket accepts originals up to 16 MB. Other buckets retain their 5 MB limit. No object rename or backfill is needed. New JPEG, PNG and WebP uploads use a file signature for the MIME type and extension. Original files may contain metadata such as GPS tags. Remove sensitive details before upload.

## Regression checks with dedicated accounts

1. Sign in as an admin and use a private test group with no customers. Leave push off. Pick a portrait screenshot, replace it with a square PNG, then select a 3840 by 2160 chart. Check the preview after each selection. Cancel the picker and confirm the previous selection remains.
2. Publish to the test group only. Open the post as an active test member from Feed and Groups. For a post with a test notification, also open Notification details. Compare the four edges of each image with the original.
3. Tap the chart. Pinch outward, drag, double-tap to fit and double-tap to magnify. Confirm Fit restores the original bounds. Press Android Back once to return to the post. Repeat after changing themes.
4. Open Edit on the admin side. Preview a replacement and cancel. The existing attachment must remain. Repeat and save. Check the new image on the member side after refresh. Replacing a chart changes only the attachment reference and preserves the previous stored file.
5. Disable network access before loading a new image. Restore connectivity and use Retry. A new access URL should be requested. A signed URL is valid for 60 seconds. Never log or share it.
6. Verify a locked or expired test member cannot fetch new private chart or cover URLs. An individual post recipient can still see charts on posts addressed directly to them. Test public broadcasts separately.
7. Inspect only the test object's MIME type and size in Storage. Compare the original and retrieved bytes in a controlled test environment. Do not use customer posts, payment proofs or production account credentials in fixtures.

## v0.8.3 storage maintenance

Chart, group cover and payment proof selections stay local until submission. Each selection shares a single upload promise across repeated saves. If a retry encounters a path conflict, the client checks the stored bytes before accepting the existing file. Separate posts retain separate storage paths and independent access rules.

The hourly media-cleanup job uses a dedicated Vault secret. It accepts no paths from callers. Only private app-generated image keys in charts, group-images, proofs, avatars and qr are considered. Unknown names and objects with inconsistent owners are skipped. Every reference, including disabled groups, soft-deleted posts and historical payments, protects its object.

After 24 hours without an attachment, the database rechecks the object ID and references, then claims at most 40 objects per run. Reference triggers cancel pending candidates or reject a stale save once removal starts. The worker deletes via the Storage API. Failed operations are retried on later runs. Claimed path records are retained to prevent stale references. To pause maintenance, disable only the media-cleanup cron job. Do not delete storage metadata directly.
