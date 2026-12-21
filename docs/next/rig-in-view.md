# the rig draws only what's in the window

## Status

- [x] The baked rig skips its triangles outside the window (`src/render/rigkit/inview.ts`): 23,000 to 33,000 fewer on every rig on Lite, same picture, same draw calls. Makes room for the new machines. Not yet timed on a real phone.
