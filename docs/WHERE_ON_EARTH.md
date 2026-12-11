# Where on earth is this?

Gesture-controlled Earth with three modes (home screen): **Play the game**, **Explore**, **My footprint**. Same Earth renderer, hand tracker and camera as before; modes are UI state only.

- **Play**: one category per day (GeoGuessr, Cuisine, Nature and wildlife, Mix), exactly 3 questions, 60 s each, thumbs-up (1 s) submits. Deterministic edition per UTC date + category + bank version (`src/atlas/daily.js`); progress, locked category and elapsed time persist in localStorage (browser-local only, not enforced across devices). Gate: median hand-tracking >= 27 Hz and p10 >= 22 Hz over 5 s before the game starts (`src/atlas/compat.js`, unchanged from the original gate).
- **Explore**: thumbs-up plants a flag (anchored to coordinates, rename/colour/note/wishlist/delete/undo), "Take me somewhere" (`src/data/discover.json`).
- **My footprint**: discoveries (gold), flags (own colours), wishlist (blue), travels (green), stats, streaks, share images/video, JSON export/import/clear.
- **Pointing**: one extended index finger over any button for 1 s activates it (`src/atlas/pointer.js`). External links (flights, Airbnb, WhatsApp, Maps) open only after a real click: gesture-activated ones show an ordinary link.

## Data and licences
- Question bank: `src/data/bank/*.json` (92 questions: 30 GeoGuessr, 30 Cuisine, 32 Nature). Photos in `public/q2/` are Wikimedia Commons (CC0 / CC BY / CC BY-SA / public domain); author, licence and source are stored per question and shown in the app. Facts: English Wikipedia (CC BY-SA); UNESCO pages were not reachable, so no claim is sourced to UNESCO directly. Bump `BANK_VERSION` in `questions.js` when the bank changes.
- `src/data/discover.json`: 45 places, coordinates from Wikipedia (CC BY-SA).
- Countries: `countries.json` (mledoze/countries ODbL, World Bank 2025 population CC BY 4.0), `countries-extra.json` (landlocked/area from mledoze, capitals Natural Earth public domain; island and script lists hand-curated, see `COUNTRIES.md`).
- Places GeoNames (CC BY 4.0), boundaries Natural Earth, local names OpenStreetMap (ODbL), descriptions Wikipedia API (CC BY-SA). Satellite imagery: Esri (development comparison only) or MapTiler (needs a key for production).
- QR codes: `qrcode-generator` (MIT), generated locally. Dev-only: `jsqr` (Apache-2.0) decodes QR codes in tests.

## Tests
`npm test` (unit + bank validation against real boundaries). End-to-end checks used headless Chrome with a fake camera and injected hand landmarks, not a real webcam.

## Home-screen weather (clouds and rain)
- **Blow to make clouds:** `public/face.worker.js` runs MediaPipe Face Landmarker (`public/models/face_landmarker.task`, Google, Apache-2.0) on the CPU at about 10 Hz, only while the home screen is showing. `src/atlas/weather-gestures.js` turns the mouth blendshapes into a blow (pursed, rounded lips, jaw barely open, no smile or stretch, held 0.22 s). Clouds are procedural noise textures drawn on two canvases (behind and in front of the Earth).
- **Rain:** index finger held upright, then swept down through about 95 degrees within 1.3 s (reuses the hand-tracking results). Cancelled while a menu item is being pointed at or an Earth gesture is active. Rain falls from the user's clouds, or from a light temporary cloud layer if there are none.
- **Microphone (optional, off by default, Settings):** loudness only, read through an analyser that is never connected to the speakers, recorded, stored or sent. It only lowers the blow thresholds a little; it never triggers clouds alone.
- **Settings:** weather on/off, rain sound on/off, breath microphone on/off, hand tracking points on/off.
- **Performance:** if hand tracking falls below 80 percent of the camera rate the weather sheds density first, then stops the face worker.
- **Not built / limits:** the galaxy background and person segmentation were removed earlier, so clouds and rain sit over the webcam picture; rain is "in front of" and "behind" the Earth, not the person. Blow detection has not been tested on a real face; thresholds may need tuning.
