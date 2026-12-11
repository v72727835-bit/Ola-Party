# Gift art credits

All gift art is imported from open-licensed emoji sets. Nothing here is drawn by us or taken from another app.

- **Google Noto Animated Emoji** (`lottie/*.json`, and the still `<id>.png` of the same gifts): © Google, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Source: https://googlefonts.github.io/noto-emoji-animation/
- **Microsoft Fluent Emoji 3D** (the remaining `<id>.png` and `motion/*.webp`): © Microsoft, licensed under the [MIT License](https://github.com/microsoft/fluentui-emoji/blob/main/LICENSE). Source: https://github.com/microsoft/fluentui-emoji

`scripts/fetch-gift-art.py` re-downloads the art; `scripts/gift-sources/*.json` maps each gift to its source emoji. GIF gifts come live from GIPHY at send time and are never stored in the app, as GIPHY's terms require.

## Full-screen videos (builtin/mp4)

Made by `scripts/build-alpha-mp4.py` from the gift stills above (Noto CC BY 4.0 / Fluent MIT): our own motion, rays and particles. Not taken from any other app.
