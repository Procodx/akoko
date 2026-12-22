# Go-slow landing page

Open `index.html` by double-clicking it. Everything (3D, fonts, code) is inside that one file and it works offline.

To change it, edit the files in `src/`, then run:

    npm install
    npm run build

- `src/index.html`  words, colours, layout
- `src/main.js`     what happens as you scroll (the `STEPS` list holds each part's caption; `COL` holds the strap colours)
- `src/watch.js`    the 3D watch, one block per part
- `src/lcd.js`      the digits on the display

The watch and the akoko name are original. The specs (weight, 10 bar, seven years) are placeholders.
Fonts: Danfo and Familjen Grotesk, both open licence (OFL). 3D: three.js. Smooth scroll: Lenis.
