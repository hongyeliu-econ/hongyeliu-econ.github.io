# Hongye Liu

[Academic homepage](https://hongyeliu-econ.github.io/) · Department of Economics, Tsinghua University

The site is served from the root of `main` by GitHub Pages. It has no build step or package dependencies.

## Editing

- Update the biography, working papers and education in `index.html`. The paper title links to the latest draft. Its summary expands in place.
- Replace `portrait.png` to update the profile picture. The header and browser tab use a separate 144 × 144 copy of the emblem in `favicon.png`.
- Change typography, layout and theme colors in `styles.css`.
- The Chinese name uses a three-character [Noto Serif SC](noto-serif-sc-license.txt) subset. Update the font subset and CSS Unicode range if the name changes.
- The navigation, theme switch and email copy control live in `site.js`.
- `mesh.js` draws two layers of full-screen curves. The animation pauses in hidden tabs and respects the visitor’s reduced motion setting. Only the color theme is saved.

To preview changes, run `python3 -m http.server 8000 --bind 127.0.0.1` in the project directory and open [localhost](http://127.0.0.1:8000/).

The site hosts the Latin subsets of [Newsreader](newsreader-license.txt), [Inter](inter-license.txt) and [Almendra](almendra-license.txt) under the SIL Open Font License. The footer quotation comes from the [Kinship ending of Cultist Simulator](https://cultistsimulator.fandom.com/wiki/Endgame_conditions#Kinship).
