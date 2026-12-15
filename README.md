# Hongye Liu

[Academic homepage](https://hongyeliu-econ.github.io/) · Department of Economics, Tsinghua University

GitHub Pages publishes the root of `main`. The site uses plain HTML, CSS and JavaScript and needs no build step.

## Where to edit

| Task | File |
| --- | --- |
| Update the biography, email, research or education | [index.html](index.html) |
| Replace the profile picture | [Original PNG](assets/images/portrait.png) and [WebP copy](assets/images/portrait.webp) |
| Change the header emblem | [assets/images/thorn-ring.svg](assets/images/thorn-ring.svg) |
| Change the browser and Apple touch icons | [assets/images/favicon.png](assets/images/favicon.png) |
| Adjust typography, spacing, colors or mobile layout | [assets/css/styles.css](assets/css/styles.css) |
| Change the navigation, theme switch or email copy button | [assets/js/site.js](assets/js/site.js) |
| Adjust the interactive curves and paper boat animation | [assets/js/background.js](assets/js/background.js) |
| Manage web fonts and their licenses | [assets/fonts/](assets/fonts/) |

## Common updates

- **Add a paper.** Copy an `<article>` inside `#research` in `index.html`. Update the status, date, title, PDF link, coauthor links and summary. Keep the visible date and the `datetime` attribute in sync.
- **Replace the portrait.** Replace `assets/images/portrait.png`. In that directory, run `cwebp -q 88 -m 6 -metadata none portrait.png -o portrait.webp` to refresh the smaller WebP copy. In `index.html`, update the dimensions and alt text, then increment `?v=` on all three portrait URLs. The header emblem and browser icon are independent of the portrait.
- **Change a font.** Font paths in the stylesheet start with `../fonts/`. Match any preloads in `index.html` to the same files. The Chinese name uses a three-character subset, so changing the characters also requires updating the font and its CSS `unicode-range`.
- **Publish a style or script change.** Increment the corresponding `?v=` number in `index.html` to refresh cached copies. Commit the changed files together on `main`.

## Local preview

Run the following command from the repository root and open [localhost](http://127.0.0.1:8000/).

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

## Credits

The site hosts subsets of [Newsreader](assets/fonts/newsreader-license.txt), [Inter](assets/fonts/inter-license.txt), [Almendra](assets/fonts/almendra-license.txt) and [Noto Serif SC](assets/fonts/noto-serif-sc-license.txt) under the SIL Open Font License. The footer quotation comes from the [Kinship ending of Cultist Simulator](https://cultistsimulator.fandom.com/wiki/Endgame_conditions#Kinship).
