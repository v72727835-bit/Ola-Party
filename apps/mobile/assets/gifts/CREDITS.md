# Gift art credits

All gift art is imported from open-licensed emoji sets. Nothing here is drawn by us or taken from another app.

- **Google Noto Animated Emoji** (`lottie/*.json`, and the still `<id>.png` of the same gifts): © Google, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Source: https://googlefonts.github.io/noto-emoji-animation/
- **Microsoft Fluent Emoji 3D** (the remaining `<id>.png`, `motion/*.webp`, and every `../gifts3d/<id>.png`, the 3D stills the Gift Wall shows for gifts whose main art is a Noto emoji): © Microsoft, licensed under the [MIT License](https://github.com/microsoft/fluentui-emoji/blob/main/LICENSE). Source: https://github.com/microsoft/fluentui-emoji

`scripts/fetch-gift-art.py` and `scripts/fetch-gift-art-3d.py` re-download the art; `scripts/gift-sources/*.json` maps each gift to its source emoji. GIF gifts come live from GIPHY at send time and are never stored in the app, as GIPHY's terms require.
