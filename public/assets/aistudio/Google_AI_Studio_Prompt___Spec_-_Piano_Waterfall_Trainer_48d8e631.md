# Project Specification & Prompt for Google AI Studio
**App Name:** PianoFlow (Private Song-to-Waterfall Trainer)  
**Target Platform:** Responsive Web App (Tablets & Phones, Portrait & Landscape)  
**Target Hardware:** Configurable Keyboard (Default: 61-key Yamaha-style layout, with 76/88-key options)

---

## 1. Ready-to-Paste Prompt for Google AI Studio

Copy and paste the block below directly into **Google AI Studio** to generate the initial single-file web application:

> **Prompt:**
> Build a sleek, modern, single-file responsive web application called **PianoFlow** — a private, "Guitar Hero for piano" falling-notes trainer designed to be used on tablets and phones placed on a piano music stand (supporting both portrait/vertical and landscape/horizontal orientations).
>
> **Core Features:**
> 1. **Song Request / Loader Bar:**
>    - Include a top search/request input (e.g., *"Type a song, e.g., My Neighbor Totoro Main Theme..."*) with a mock/starter library of built-in demo melodies (including a playable simplified arrangement of a whimsical anime-style main theme / Totoro-inspired melody, Ode to Joy, and Twinkle Twinkle) so the app works immediately out of the box.
>    - Include a **"Load .MIDI File"** button so the user can import any real `.mid` file from their phone/tablet storage using a lightweight MIDI parser.
> 2. **60 FPS Waterfall Canvas Animation:**
>    - Render falling note bars moving smoothly downward toward a glowing horizontal "Hit Line" sitting right above a visual piano keyboard.
>    - Color-code **Right Hand (Melody)** in vibrant Cyan/Blue and **Left Hand (Accompaniment)** in warm Coral/Amber. Automatically split single-track MIDIs around Middle C (C4 / MIDI 60) if hand tracks aren't separated.
>    - Light up the corresponding piano key and emit a subtle glow/spark effect when a note bar crosses the hit line.
> 3. **Responsive Keyboard & Layout (CRITICAL):**
>    - **Default View:** 61-key layout (C2 to C7), matching common portable Yamaha keyboards (like the PSR series). Include a settings toggle for **61 / 76 / 88 keys** and a **Zoom/Fit-to-Screen** toggle.
>    - **Landscape (Horizontal):** Full-width waterfall + keyboard at the bottom; compact floating controls at the top so maximum vertical space is dedicated to seeing upcoming notes.
>    - **Portrait (Vertical):** Smart horizontal auto-scrolling or compact key view (or focused 2–3 octave active window toggle) so keys remain readable and tappable on narrow phone screens without squishing them into unusable slivers.
>    - Ensure `touch-action: manipulation` and proper safe-area insets (`env(safe-area-inset-*)`) for mobile notches and home bars.
> 4. **Audio Playback & Web MIDI Support:**
>    - Use the **Web Audio API** with a pleasant synthesized electric-piano/sine-triangle tone so notes play automatically as they cross the hit line (with a Mute toggle so the user can play solely on their real keyboard).
>    - Include optional **Web MIDI API** detection: if the user connects a USB-MIDI keyboard (via supported browsers like Chrome on Android/Desktop), highlight pressed physical keys and support **"Wait Mode"** (pauses the falling waterfall until the user presses the highlighted key(s) on their keyboard).
> 5. **Practice Controls:**
>    - Play / Pause / Restart buttons.
>    - Progress scrubber timeline.
>    - **Speed Control:** Slider from `0.25x` to `1.5x` (crucial for learning songs slowly).
>    - **Hand Filter Toggles:** Both Hands / Right Hand Only / Left Hand Only.
>    - **Loop Section (A–B Repeat):** Quick buttons to set loop start (A) and end (B) points to practice tricky bars repeatedly.
>    - **Octave Shift / Transpose:** Buttons (`-12`, `-1`, `0`, `+1`, `+12` semitones) so 88-key arrangements fit comfortably on a 61-key keyboard.
>
> **UI/UX & Aesthetic:**
> - Dark mode by default (easy on the eyes while sitting on a dimly lit music stand). Deep charcoal background (`#0b0f19`), subtle lane dividers aligned with C and F keys, glowing neon note bars, and clean white/black 3D-styled keys.
> - Use Tailwind CSS for layout and crisp Lucide-style inline SVG icons.
> - Zero external build steps; keep all HTML, CSS, and JavaScript cleanly structured in a single `.html` file.

---

## 2. Architecture & Technical Spec (Reference)

### A. Coordinate Mapping (Keyboard ↔ Waterfall)
- Standard piano keys consist of repeating 12-semitone octaves with 7 white keys.
- Every note `midi` (e.g., `60` = Middle C / C4) maps to an exact `x` coordinate and `width`:
  - **White keys:** Evenly spaced across the active octave range (`totalWhiteKeys`).
  - **Black keys:** Positioned at the boundary between specific white keys with ~`0.65×` white key width and ~`0.62×` height.
- **Responsive Rule:**
  - On **tablets/landscape**, calculate `whiteKeyWidth = canvasWidth / totalWhiteKeys`.
  - On **phones/portrait**, offer a **"Smart Focus (3 Octaves)"** mode that zooms in on the active song's note range so bars and keys remain large enough to read from a music stand.

### B. Timing & Speed Math
- Keep a single authoritative song clock in **milliseconds (`currentTimeMs`)**.
- On each `requestAnimationFrame(now)`:
  ```javascript
  const delta = (now - lastFrameTime) * playbackSpeed;
  if (!isPaused && !isWaitingForMidiKey) {
      currentTimeMs += delta;
  }
  ```
- **Falling Bar Y-Position:**
  - Let `lookAheadMs = 3000` (shows 3 seconds of upcoming notes).
  - For a note with `startMs` and `endMs`:
    - `yBottom = hitLineY - ((startMs - currentTimeMs) / lookAheadMs) * waterfallHeight`
    - `yTop = hitLineY - ((endMs - currentTimeMs) / lookAheadMs) * waterfallHeight`
    - Draw rectangle only when `yBottom >= 0 && yTop <= hitLineY`.

### C. Recommended Next Step (From Prototype → Real On-Demand Song Lookup)
Because browser-only apps cannot scrape third-party websites or run heavy AI audio transcription natively due to CORS/hardware limits:
1. **Phase 1 (Google AI Studio):** Validate the UI, waterfall feel, tempo scaling, and 61-key alignment on your phone/tablet using built-in demos and manually downloaded `.mid` files.
2. **Phase 2 (Local Backend / Antigravity):** Add a lightweight local Python/Node companion script that accepts a song name (e.g., *"Totoro Main Theme"*), searches public MIDI repositories or transcribes a solo-piano cover (using a tool like *Basic Pitch*), cleans up the tracks, and serves the `.mid` file directly to this web app.