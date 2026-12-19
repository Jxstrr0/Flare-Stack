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

## Still to wire (waits on other saves)

Looks are kept per rig by the fleet's rig number (`rigUid`, which never
changes and is never reused), which arrives with the Rig manager's fleet
(save 19). The career field `career.looks` is save version 21 (20 is the
career calendar). Until then the 3D window shows the stock look and
"Sundog 11", and the card isn't on a screen yet.
