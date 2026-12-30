# 0003: Google photos are served through a proxy

**Status:** Accepted (December 2026, PR #80)

## Context
The photo script stored Google's `photoUri` links in `image_url`. Those links expire, and 494 of 510 went dead. Google's terms also limit caching their content.

## Decision
- **Images point at the `place-photo` edge function:** `<img src={experiencePhoto(exp)}>`.
- **The function returns a 302 redirect to a fresh Google link**, or a 404 so the page shows its fallback image.
- **Links are cached briefly** in `place_photo_cache`. Each one is re-checked with a free request before it's reused.
- **Every paid Google call reserves a slot** in a daily budget (`take_photo_budget`, `PHOTO_DAILY_CAP`, default 300).
- **Photos that aren't from Google** (stock or our own) are used as stored.

## Consequences
- No dead images, and the Google bill has a hard limit.
- The function must be deployed with `--no-verify-jwt`, because browsers don't send a sign-in token for images.
- **Marketing videos never use Google photos.** Their terms don't allow it.
