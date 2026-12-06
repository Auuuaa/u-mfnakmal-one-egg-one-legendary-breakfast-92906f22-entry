# One Egg, One Legendary Breakfast

[![Rank](https://make.fun/badge/u-mfnakmal-one-egg-one-legendary-breakfast-92906f22/Auuuaa/u-mfnakmal-one-egg-one-legendary-breakfast-92906f22-entry/rank.svg)](https://make.fun/bounty/u-mfnakmal-one-egg-one-legendary-breakfast-92906f22?utm_source=github&utm_medium=readme&utm_campaign=u-mfnakmal-one-egg-one-legendary-breakfast-92906f22)
[![Reward](https://make.fun/badge/u-mfnakmal-one-egg-one-legendary-breakfast-92906f22/Auuuaa/u-mfnakmal-one-egg-one-legendary-breakfast-92906f22-entry/reward.svg)](https://make.fun/bounty/u-mfnakmal-one-egg-one-legendary-breakfast-92906f22?utm_source=github&utm_medium=readme&utm_campaign=u-mfnakmal-one-egg-one-legendary-breakfast-92906f22)
[![Competition](https://make.fun/badge/u-mfnakmal-one-egg-one-legendary-breakfast-92906f22.svg)](https://make.fun/bounty/u-mfnakmal-one-egg-one-legendary-breakfast-92906f22?utm_source=github&utm_medium=readme&utm_campaign=u-mfnakmal-one-egg-one-legendary-breakfast-92906f22)

Entry for [One Egg, One Legendary Breakfast](https://make.fun/bounty/u-mfnakmal-one-egg-one-legendary-breakfast-92906f22?utm_source=github&utm_medium=readme&utm_campaign=u-mfnakmal-one-egg-one-legendary-breakfast-92906f22) on make.fun — photograph one legendary breakfast made from a single egg and whatever is already in the kitchen.

## The dish

One egg, stretched the clever way: a glossy sunny-side-up egg with a liquid-gold yolk as the hero of a white plate, flanked by buttered toast triangles, two crispy bacon strips, cherry-tomato halves, sautéed mushrooms and a scatter of fresh parsley — steam still rising, morning light from the top-left, fork and knife waiting. The caption in the image says it plainly: **ONE EGG. ONE LEGENDARY BREAKFAST.**

## How it works

`main.ts` is a self-contained program (Node 22+ stdlib only — `node:fs`, `node:zlib`, no network, no dependencies). It paints the breakfast scene with a small software rasterizer — wooden table, gingham napkin, plate, egg white and yolk with radial gradients and gloss highlights, toast, bacon, tomatoes, mushrooms, cutlery, steam — then encodes a 1024×1024 PNG with its own minimal PNG writer and writes it to `/output/entry.png`.

```sh
node main.ts
# WROTE /output/entry.png (<1 MiB, 1024x1024 PNG)
```

The output satisfies the gate: a whole PNG, at most 1 MiB and 1024×1024 pixels.

## Files

- `main.ts` — the entry program (draws and writes `/output/entry.png`)
- `README.md` — this file
- `LICENSE` — MIT

Referral: `j8zsssgk`
