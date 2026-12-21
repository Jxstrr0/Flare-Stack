# Flare Stack on itch.io

Added 21 December 2026 (Kelbo picked "everything" from the itch.io review).

## What is different in the itch copy

itch plays an uploaded web game from `https://html-classic.itch.zone`, inside a frame on the game's itch page. The game spots that address (`ON_ITCH`, `src/game/onItch.ts`) and:

- registers no service worker (`src/pwa/register.ts`): itch serves the files itself;
- skips the Longlight Supporter check and ignores a Supporter answer already in storage (`src/game/supporter.ts`): no sign-in cookie reaches a frame on another site;
- hides the Longlight group on the pause card (`src/ui/studio.ts`): no Passport button (the zip has no bridge page) and no Support Longlight link (itch has its own donate button), and keeps no Passport stamp;
- sends no anonymous play counts (`src/game/analytics.ts`);
- keeps no cloud code (below).

The region music streams from `assets.longlight.games`, whose allowed list (R2 CORS) has had `https://html-classic.itch.zone` on it since 9 December 2026, so the itch copy has music.

## Shared storage, and why the itch copy keeps no cloud code

Every itch game runs from the one address above, so they all share one storage area: another developer's itch game can read, change or wipe what this one keeps there. Saves hold nothing personal and every save read goes through the save checks, but a cloud code is a key to a copy online.

So in the itch copy (`restoreOnly` in `src/game/save/cloud.ts`, set from `ON_ITCH` in `src/main.ts`):

- the cloud key (`flarestack.cloud`) is never read or written and no copy is ever sent: the pause card's Cloud backup group has no switch, no Back up now and no stored code;
- **Restore from the cloud** stays: type the cloud code from flarestack.longlight.games, the copy is fetched and every slot goes through `decodeSaveCode`, and the code is then forgotten. This needs the saves Worker to accept itch's address (`itch: true` on the `flarestack` line of Kelbo.Website `.github/worker/saves.js`);
- to take tours from itch to flarestack.longlight.games, use a backup file.

`tests/game/cloud.test.ts` covers it.

## Making the zip

```
npm run itch
```

That builds and packs `dist/` into `itch/flare-stack-<version>.zip` (ignored by git), leaving out `sw.js`, the Passport bridge page and `robots.txt`. itch's limits are 1,000 files, 500 MB unpacked and 200 MB a file; the script stops if the game passes one. At 1.2.30.0 it is well under all three.

## Upload settings (the game's itch edit page)

- Kind of project: **HTML**. Upload the zip and tick **This file will be played in the browser**.
- Embed options: viewport **960 × 640** (the game turns its landscape layout on there). Tick **Mobile friendly** (orientation: Portrait), **Fullscreen button** on, and **Automatically start on page load** off.
- Uploading a new zip replaces the old one. Saves stay, because itch keeps the same address.
