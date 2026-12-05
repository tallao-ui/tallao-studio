# vendor

`three.min.js` is three.js r187 (MIT, `LICENSE-three.txt`), cut down to the classes `../stage3d.js`
imports and minified, so the site loads no CDN and runs no build.

To rebuild it after changing those imports: in an empty folder, `npm pack three@0.187.0`, extract
it, write an `entry.mjs` that re-exports the same names from `./package/build/three.module.js`,
then

    npx esbuild entry.mjs --bundle --format=esm --minify --target=es2020 --outfile=three.min.js

and keep the licence banner at the top.
