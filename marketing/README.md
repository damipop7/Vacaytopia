# Vtopia marketing

Social short-video pipeline. Plan and updates: the "Vtopia Social Media Manager" doc.

- `brain/` — six short files every script reads (start here, customers, offers, voice, opinions, failed).
  Agents may suggest edits; only Dami saves them.
- `video/` — Remotion project that renders vertical videos (1080×1920) from `video/scripts.json`. Voice: `node tts.mjs` (Kokoro, free, local), then `npm run render`.

Nothing is posted without Dami's "post" for that video.
