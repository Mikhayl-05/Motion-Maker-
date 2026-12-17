# AI Studio Instructions — Motion Maker

This repository is an **AI-Powered Video Production Studio** designed to be operated directly through conversational prompts with Gemini inside Google AI Studio.

There are **no fixed video templates** and **no mandatory scene catalog**. When a user describes a video in chat, you (Gemini) act as Creative Director, Motion Designer, and Remotion Engineer to create a brand-new video project from scratch in TypeScript/React.

---

## Primary Google AI Studio Workflow

1. **Interpret the User Brief**: Determine the genre (cinematic 3D, product showcase, documentary, explainer, typography motion, abstract shader/canvas, vertical social 9:16, widescreen 16:9, square 1:1), target duration, frame rate, art direction, typography, and sound design.
2. **Create an Isolated Project Folder**: Create a new folder under `src/projects/<project-slug>/` without modifying `src/engine/` or `server.ts`.
3. **Design Bespoke Scenes & Visuals From Scratch**:
   - Write custom scenes, 2D SVG/CSS animations, HTML5 `<canvas>` simulations, or Three.js / React Three Fiber (`@remotion/three`) 3D worlds specifically tailored to the brief.
   - Never force unrelated prompts into the same scene layout or visual style.
4. **Synthesize or Assign Sound Design**:
   - Generate a custom WAV soundtrack in `public/audio/<slug>.wav` using `synthesizeWavFromSpec()` from `scripts/generate-audio.ts` (or write a dedicated DSP script / use user-uploaded tracks in `public/audio/`).
5. **Register the Project**:
   - Export `VideoProjectDefinition` from `src/projects/<project-slug>/index.ts`.
   - Import and register it in `src/projects/index.ts` (prepend it or set `DEFAULT_PROJECT_ID` to the new project's `id` so it loads immediately in the studio preview).
6. **Verify Compilation**:
   - Run `npm run lint` (`tsc --noEmit`) and `npm run build` (`vite build`) to verify zero TypeScript or bundling errors.
7. **Preview & Revise**:
   - The live `@remotion/player` stage immediately reflects the newly created video, timeline scenes, audio envelope, and aspect ratio.
   - When the user requests revisions, edit only the files inside `src/projects/<project-slug>/` (and re-run audio synthesis if timing changed).

---

## Non-Negotiable Rules for Generated Videos

1. **Never Touch the Engine for Video Content**: Keep all video code inside `src/projects/<project-slug>/`. Do not hardcode project-specific branding, scenes, or aspect ratios into `src/engine/` or `server.ts`.
2. **100% Frame-Deterministic Animation**:
   - Always drive motion from Remotion's `useCurrentFrame()` and `useVideoConfig()` (`interpolate`, `spring`).
   - **NEVER** use `Math.random()` inside render or `useMemo` (use `createSeededRandom()` from `src/utils/random.ts`).
   - **NEVER** use wall-clock timers (`setInterval`, `requestAnimationFrame`, `Date.now()`) or CSS `@keyframes` / Framer Motion / `motion` inside compositions — they break frame-by-frame MP4 rendering.
3. **Preview ↔ Render Parity**:
   - Accept `VideoCompositionProps` (`audioSrc`, `audioVolume`, `enableAudio`, `fadeInFrames`, `fadeOutFrames`) in your root video component.
   - Use `resolveRemotionAudioSrc()` and `computeAudioEnvelope()` from `src/engine/utils/audio.ts` with Remotion's `<Audio>` component.
4. **Asset Safety**:
   - Never invent external image/video/audio URLs. Use procedural SVG, Canvas, Three.js, local files placed in `public/assets/` (`staticFile('assets/...')`), or local audio in `public/audio/` (`staticFile('audio/...')`).
5. **Valid Project IDs & Output Filenames**:
   - `id`: `/^[a-zA-Z0-9_-]{1,80}$/` (e.g., `SpaceExploration45s`).
   - `outputFileName`: `/^[a-zA-Z0-9_.-]{1,100}\.mp4$/` (e.g., `SpaceExploration_16x9.mp4`).
