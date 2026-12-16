# Hongye Liu

[Academic homepage](https://hongyeliu-econ.github.io/) · Department of Economics, Tsinghua University

GitHub Pages publishes the root of `main`. The site uses plain HTML, CSS and JavaScript and needs no build step.

## Where to edit

| Task | File |
| --- | --- |
| Update the biography, email, research or education | [index.html](index.html) |
| Edit the portrait, eyelid paths and background symbols | [assets/images/portrait.svg](assets/images/portrait.svg) |
| Adjust the blink interval, symbol scaling and thorn rotation | [assets/js/portrait.js](assets/js/portrait.js) |
| Change the header emblem | [assets/images/thorn-ring.svg](assets/images/thorn-ring.svg) |
| Change the browser and Apple touch icons | [assets/images/favicon.png](assets/images/favicon.png) |
| Adjust typography, spacing, colors or mobile layout | [assets/css/styles.css](assets/css/styles.css) |
| Change the navigation, theme switch or email copy button | [assets/js/site.js](assets/js/site.js) |
| Adjust the interactive curves and paper boat animation | [assets/js/background.js](assets/js/background.js) |
| Manage web fonts and their licenses | [assets/fonts/](assets/fonts/) |

## Common updates

- **Add a paper.** Copy an `<article>` inside `#research` in `index.html`. Update the status, date, title, PDF link, coauthor links and summary. Keep the visible date and the `datetime` attribute in sync.
- **Edit the portrait.** The homepage embeds two same-origin SVG files. Keep the `eye` and `thorns` IDs for the animations. Each symbol's `data-period` gives the seconds for one complete cycle. Set the outline colors on the symbol groups in the SVG. The eyes blink every 4–8 seconds and the white thorns turn every 8–15 seconds. Motion pauses in hidden tabs and respects reduced motion. Preview over HTTP to allow access to the SVG documents.
- **Replace the artwork.** When changing the subject, update the [WebP fallback](assets/images/portrait.webp), the [PNG for structured data](assets/images/portrait.png) and the accessible name in `index.html`. Increment the changed asset URLs' `?v=` values. The browser icon is independent of the header emblem.
- **Tune the curves.** `background.js` also serves as its own worker. Keep it on the same origin. Browsers without worker canvas support use the same renderer on the page. On a 60 Hz display the curves normally draw at 20 fps while drifting and 30 fps during interaction. `fitBitmap` keeps strokes within one bitmap pixel even at high display scaling. `draw` compensates with opacity and simplifies nearly straight segments without changing the simulation grid. Sustained delays reduce the drawing rate and pixel budget and turn off the remaining small backdrop blurs. Quality recovers in stages.
- **Change a font.** Font paths in the stylesheet start with `../fonts/`. Match any preloads in `index.html` to the same files. The Chinese name uses a three-character subset, so changing the characters also requires updating the font and its CSS `unicode-range`.
- **Publish a style or script change.** Increment the corresponding `?v=` number in `index.html` to refresh cached copies. Commit the changed files together on `main`.

## Local preview

Run the following command from the repository root and open [localhost](http://127.0.0.1:8000/).

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

## Credits

The site hosts subsets of [Newsreader](assets/fonts/newsreader-license.txt), [Inter](assets/fonts/inter-license.txt), [Almendra](assets/fonts/almendra-license.txt) and [Noto Serif SC](assets/fonts/noto-serif-sc-license.txt) under the SIL Open Font License. The footer quotation comes from the [Kinship ending of Cultist Simulator](https://cultistsimulator.fandom.com/wiki/Endgame_conditions#Kinship).
