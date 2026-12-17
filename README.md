# Motion Maker — AI Video Production Studio

**Motion Maker** is a code-based AI Video Production Studio powered by **Remotion**, **Three.js / React Three Fiber**, **HTML5 Canvas**, **SVG**, and **Express**. It is built specifically for conversational video creation in **Google AI Studio**: describe any video concept to Gemini in chat, and Gemini authors bespoke scenes, 3D/2D graphics, animations, typography, and sound design from scratch inside `src/projects/`.

---

## Key Capabilities

- **Zero Template Lock-In**: Every generated video lives in its own isolated module under `src/projects/<slug>/` with custom aspect ratio, frame rate, duration, scene structure, and visual technology.
- **Live Interactive Stage**: Adaptive-aspect `@remotion/player` viewport with frame-by-frame stepping (`-1f`/`+1f`), scene-segment timeline bar, playhead scrubbing, and loop/mute controls.
- **Preview ↔ Render Parity**: Audio track selection, master gain, fade-in/out envelopes, dimensions, and frame rates are passed identically to both live preview and server-side H.264 MP4 rendering.
- **Audio & Asset Management**: Upload local audio tracks (`public/audio/`) and media/3D/font assets (`public/assets/`) directly through the studio UI.
- **Server-Side MP4 Export**: Bundles and renders compositions via `@remotion/bundler` + `@remotion/renderer` (Headless Chrome SwANGLE + FFmpeg) and verifies deliverables with `ffprobe`.

---

## Quick Start

```bash
npm install
npm run dev
```

The development server listens on `http://0.0.0.0:3000`.

### Useful Scripts

- `npm run dev` — Starts Express + Vite middleware studio server on port `3000`.
- `npm run build` — Builds production frontend into `dist/`.
- `npm start` — Runs production server via Node.js (`node server.ts`).
- `npm run lint` — Runs TypeScript type checking (`tsc --noEmit`).
- `npm run synth:audio` — Generates the reference WAV soundtrack in `public/audio/`.
- `npm run render:video` — Renders the active composition to `out/*.mp4`.

---

## Documentation

- [`AI_STUDIO_INSTRUCTIONS.md`](./AI_STUDIO_INSTRUCTIONS.md) — Workflow and rules for Gemini inside Google AI Studio.
- [`ARCHITECTURE.md`](./ARCHITECTURE.md) — Production Engine vs. Generated Projects architecture and API reference.
- [`VIDEO_GENERATION_GUIDE.md`](./VIDEO_GENERATION_GUIDE.md) — Technical guide to building 2D, 3D, Canvas, Typography, and Audio compositions.
