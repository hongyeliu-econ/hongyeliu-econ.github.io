# Hongye Liu

[Academic homepage](https://hongyeliu-econ.github.io/) · Department of Economics, Tsinghua University

The site is served from the root of `main` by GitHub Pages. It has no build step or package dependencies.

## Editing

- Update the biography, working papers and education in `index.html`. The paper title links to the latest draft. Its summary expands in place.
- Replace `portrait.png` with a square image to change the profile picture.
- Change typography, layout and theme colors in `styles.css`.
- The navigation, theme switch and email copy control live in `site.js`.
- The Background menu offers Waves, Mesh and Plain. The first two can be paused. The canvas in `mesh.js` honors reduced motion by default and pauses when the tab is hidden. Theme, background and motion preferences stay in the visitor’s browser.

To preview changes, run `python3 -m http.server 8000 --bind 127.0.0.1` in the project directory and open [localhost](http://127.0.0.1:8000/).

The site hosts the Latin subsets of [Newsreader](https://github.com/productiontype/Newsreader) and [Inter](https://rsms.me/inter/). Both are distributed under the SIL Open Font License. See the licenses for [Newsreader](newsreader-license.txt) and [Inter](inter-license.txt).
