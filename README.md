# Hongye Liu

[Academic homepage](https://hongyeliu-econ.github.io/) · Department of Economics, Tsinghua University

The site is served from the root of `main` by GitHub Pages. It has no build step or package dependencies.

## Editing

- Update the biography, working papers, citations and education in `index.html`. The paper title and PDF button both link to the authors’ latest version.
- Replace `portrait.png` with a square image to change the profile picture.
- Change typography, layout and theme colors in `styles.css`.
- The navigation, theme switch and citation controls live in `site.js`.
- The interactive background is drawn in `mesh.js`. It respects reduced motion by default. The motion and theme controls save preferences locally in the visitor’s browser.

To preview changes, run `python3 -m http.server 8000 --bind 127.0.0.1` in the project directory and open [localhost](http://127.0.0.1:8000/).

The self-hosted Latin subset of [Inter](https://rsms.me/inter/) is distributed under the [SIL Open Font License](inter-license.txt).
