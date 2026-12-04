# Holiday Celestial Memories

Decorate an interactive 3D Christmas tree with your own photos, choose a holiday soundtrack, and share a tree with friends. Explore four color themes, switch the tree into a galaxy or heart collage, and try hand gestures with an optional webcam.

**[Open Holiday Celestial Memories](https://anna233333.github.io/holiday-celestial-memories/)**

Built with HTML, CSS, and JavaScript. Three.js and the optional MediaPipe hand tracker load from a CDN. There is no build step.

## Quick start

1. Drag the tree to orbit it, and scroll or pinch the screen to zoom. Pick a theme in the top bar.
2. Choose **Add Memories** to replace up to 12 illustrated Polaroids with your photos. Choose **Zoom Photo** for a closer look at a front-facing frame.
3. Open **Music** to play Atlas Audio’s “Christmas Music” or Clavier Music’s “We Wish You a Merry Christmas.” Both tracks loop and can be paused or switched from the menu.
4. Try the **Auto-Pilot Demo**, or turn on the camera and open the gesture guide. Press **H** or select the eye icon for Zen Mode. The active webcam preview stays visible so you can see your hand.

## Photos and sharing

Each fresh tab starts with the default tree. Your original photo files and theme are saved in IndexedDB for that tab’s session, so refreshing that tab keeps your edits. If you close it and open the regular site in a new tab, you start with the defaults again.

**Share My Tree** creates a snapshot link with the active theme and up to four 140×140 WebP thumbnails. Opening that link later shows the snapshot in any tab. Anyone with the link can view it. The site asks is.gd to shorten eligible public links and copies the full link when shortening is unavailable.

Select **Back to My Tree** to return to your tree in the current tab. Share from the live site when sending a tree to someone else. Local preview links work on your device only.

## Run it locally

Serve the folder over HTTP so your browser can load the JavaScript modules. From this folder, run this command and open [the local preview](http://127.0.0.1:8000/).

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Use a browser with WebGL 2 and an internet connection. Camera gestures require localhost or HTTPS and browser camera permission.

## Deployment

GitHub Pages serves the root of `main` at the live link above. To publish a copy from another repository, choose **Deploy from a branch** in **Settings → Pages**, then select `main` and **/(root)**. Keep `index.html`, `styles.css`, `src/`, and `assets/` together so the relative links resolve.

## Where to edit

- `index.html` and `styles.css` define the page and controls.
- `src/main.js` connects the controls, camera, music, Auto-Pilot, and sharing.
- `src/scene.js` contains the 3D camera, lighting, decorations, and bloom.
- `src/particles.js` contains the theme presets and particle shapes.
- `src/photos.js` builds the Polaroids and handles photo zoom, local storage, and share thumbnails.
- `src/gestures.js` loads MediaPipe and translates hand poses into controls.
- `assets/music/` contains the two soundtrack options.
