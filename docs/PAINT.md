# Rig names and paint

Added 19 Dec 2026 (Kelbo's visual push). Looks only: a rig's name and
colours never change the well, the money or the rig's limits.

## What the player gets

- A **name** for each of Sundog's rigs (up to 20 letters). Blank keeps the
  default: rig 1 is "Sundog 11", rig 2 "Sundog 12", and so on.
- **Paint** for three parts: mast and rails, drawworks and pumps, and the
  shacks, from nine colours (`src/data/rig/paint.json`), plus Longlight purple for Longlight Supporters (shown only while the phone knows the player is a Supporter; otherwise that part shows its stock colour).
- In the 3D window, the rig wears its paint, and a **name banner** hangs on
  the rig floor's front rail facing the doghouse ("Sundog Drilling Ltd." over
  the rig's name), lit by the sky and the floods.

## How it works

| File | Job |
| --- | --- |
| `src/game/rigLook.ts` | Pure: the look type, default names, tidying a typed name, looks kept per rig number, the save check (`isRigLooks`), and the look on show (`showLook` / `onShownLook`). |
| `src/render/paint.ts` | Re-colours the baked rig's materials by name (both the first rig and rig v2), the game's own parts that wear the stock colours, and draws the banner. No edits to `bakedRig.ts` or `kitRig.ts`. |
| `src/ui/rigLook.ts` | The "Name and paint" card: name box, colour rows with each colour's name in words, a little rig drawing that takes the colours as you tap, Stock paint, Save and Cancel. |
| `src/data/rig/paint.json` | Parts, the materials each tints on each rig, the colours, the banner's spot. |

A part keeps each material's own brightness (a textured material is
scaled up to undo its texture's grey) and takes the colour's hue, so the
lightmaps and textures still read right in any colour.

## In the career (save 20)

Looks are kept in `career.looks`, one per rig, keyed by the fleet's rig
number (`rigUid`, which never changes and is never reused). A rig with no
look saved shows the stock paint and its default name, so a stock look with
no name isn't stored at all. An older career loads with none.

- **Career screen:** the Rigs list opens with the rig you sit in and its
  **Name and paint** button. A Rig manager gets the button on every rig of
  the Fleet card instead.
- **Fleet:** rigs are called by name everywhere on the career screen (the
  Fleet card, Send buttons, the fleet report, call-outs): "Sundog 12 handed
  over…", or the name you gave it.
- **3D window:** `main.ts` (`followLook`) shows the look of the rig being
  drilled: the rig you sit in, or a fleet rig's while you're in its chair on
  a call-out. Free play, the daily tour and practice wells show stock.
- **Still to come:** the rig's name on the photo stamp, the well report and
  the share card.
