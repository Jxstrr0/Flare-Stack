# a top drive, block and drawworks that work like the real thing

## What's new

- A new top drive, travelling block and drawworks: sheaves turn, the line spools on the drum, and the service loop swings.
- The block has weight now: it gathers speed, settles, and dips as it takes the string.
- Near the torque limit the pipe drags and surges and the top drive shudders. A stall winds it up.

## Status

- [x] Hoisting and rotating gear rebuilt in the machine paint (`src/render/hoist.ts`, `hoistmotion.ts`): one draw call, driven by the block's height; the baked drawworks and crown sheaves are hidden (`rigkit/hide.ts`). Not yet seen on a real phone.
