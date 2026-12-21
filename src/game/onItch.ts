// Adapted from On-The-Record game/ui/on-itch.ts (21 Dec 2026)
//
// True in the itch.io copy of the game. Every itch game is served from the
// same address (html-classic.itch.zone), so they all share one storage area:
// another game there could read what this one keeps. The itch copy keeps no
// cloud code (cloud backup is Restore only there), ignores a stored Supporter
// answer, has no Passport button and no support links (itch has its own
// donate button). See docs/ITCH.md.

export const ON_ITCH =
  typeof location !== 'undefined' && /(^|\.)(itch\.zone|itch\.io|hwcdn\.net)$/.test(location.hostname);
