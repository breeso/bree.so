# bree.so

The website for [Bree](https://github.com/breeso/bree): the landing page and the documentation at [bree.so](https://bree.so).

The docs are not written here. `build.mjs` renders them from `docs/` in [breeso/bree](https://github.com/breeso/bree) and [breeso/bree-go](https://github.com/breeso/bree-go), so a docs change goes to those repositories. The landing page's rule and tests are read from the templates `bree init` writes.

## Build

Requires Node 22 or newer.

```bash
npm ci
npm run build    # writes dist/
npm run serve    # http://127.0.0.1:7180
node check-links.mjs
```

The build reads the docs from `../bree` and `../bree-go` when they are checked out beside this repository, from `BREE_SRC` and `BREE_GO_SRC` when set, and otherwise clones them into `.sources/`. A docs page missing from the sidebar in `build.mjs` fails the build.

## Deploy

`.github/workflows/deploy.yml` builds and publishes to GitHub Pages on every push to `main`, daily (to pick up docs changes), and when run by hand.

## License

MIT, like Bree.

The display font in `src/fonts/`, Geist Pixel Square, is under the SIL Open Font License: see `src/fonts/geist-pixel-OFL.txt`.
