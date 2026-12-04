# Holiday Celestial Memories

An interactive 3D Christmas tree made with HTML, CSS, and JavaScript. Three.js and the optional MediaPipe hand tracker load from a CDN. There is no build step.

## Run it locally

Serve the folder over HTTP so your browser can load the JavaScript modules. From this folder, run this command and open [the local preview](http://127.0.0.1:8000/).

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Use a browser with WebGL 2 and an internet connection. Camera gestures require localhost or HTTPS and browser camera permission.

## Explore the scene

- Drag to orbit. Scroll or use a two-finger pinch to change the camera distance.
- Use the bottom controls to assemble the tree, scatter it, open a front-facing photo, form a heart collage, or spell out “Merry Christmas.” Photo zoom favors unseen photos, then those shown least recently. Select **Zoom Photo** again or press **Esc** to close the close-up.
- Choose one of four presets from the theme picker. **Add Memories** replaces up to 12 illustrated placeholders. Your original files and theme are saved in IndexedDB in this browser, so they come back when you reload the same site.
- **Share My Tree** copies a link with your current theme and up to the first four uploaded photos as 140×140 WebP thumbnails. On a public URL, the app sends that link to is.gd for shortening when it fits their limit. Anyone with the link can view the shared thumbnails. If shortening is unavailable, the app copies the full link. Local preview links work on this device only.
- Open a `#tree=` link to view the sender’s tree. **Back to My Tree** restores your own saved photos and theme.
- Select **Camera On** for the webcam preview and its built-in gesture guide. Auto-Pilot cycles through the scene while the camera is off.
- Open **Music** beside the theme picker for Atlas Audio’s “Christmas Music” or Clavier Music’s “We Wish You a Merry Christmas.” Select a track to start it, or use the same menu to pause or resume it.
- For photo zoom, touch the tips of your thumb and index finger. For the heart collage, form a heart with both hands or cross your thumb and index finger into a visible X with the other fingers tucked.
- Select the eye icon or press **H** for Zen Mode. The webcam preview and hand landmarks stay visible. If the camera is off, use **Camera On** in the corner to start it. Press **H**, press **Esc**, or double-tap the scene to restore the menus.

## Publish with GitHub Pages

Put `index.html`, `styles.css`, `src/`, and `assets/` together in the root of the branch you use for the site. In the repository’s **Settings → Pages**, choose **Deploy from a branch**, select that branch and **/(root)**, then save. The relative paths also work when the site is served at a repository subpath.

## Where to edit

- `index.html` and `styles.css` define the page and controls.
- `src/main.js` connects the buttons, states, camera, and Auto-Pilot.
- `src/scene.js` contains the 3D camera, lighting, decorations, and bloom.
- `src/particles.js` contains the theme presets and particle shapes.
- `src/photos.js` builds the Polaroids and handles image loading and zoom.
- `src/gestures.js` loads MediaPipe and translates hand poses into controls.
