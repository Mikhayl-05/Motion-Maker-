# Architecture — Motion Maker

Motion Maker separates the **Production Engine** (studio UI, Remotion player, timeline, asset/audio management, MP4 render pipeline) from **Generated Video Projects** (the creative compositions built per prompt).

---

## Directory Structure

```text
├── server.ts                          # Express API + Vite dev middleware / static prod server (port 3000)
├── remotion.config.ts                 # Remotion CLI / renderer defaults (swangle + jpeg)
├── scripts/
│   ├── generate-audio.ts              # Deterministic 48kHz stereo PCM WAV synthesizer
│   └── render-video.ts                # Programmatic @remotion/bundler + @remotion/renderer MP4 exporter
├── public/
│   ├── audio/                         # Local WAV/MP3/OGG/M4A/AAC tracks served at /audio/*
│   └── assets/                        # Local images, fonts, 3D GLB/GLTF, and video clips served at /assets/*
├── out/                               # Rendered H.264 MP4 deliverables
└── src/
    ├── main.tsx                       # Browser React entry point
    ├── App.tsx                        # Mounts StudioWorkspace
    ├── remotion-entry.ts              # Remotion CLI/renderer entry point (registerRoot)
    ├── Root.tsx                       # Dynamically registers <Composition> for every entry in VIDEO_PROJECTS
    ├── utils/
    │   └── random.ts                  # Seeded Mulberry32 PRNG and deterministic easing helpers
    ├── engine/                        # A. Production Engine (Project-Agnostic)
    │   ├── types.ts                   # VideoProjectDefinition, SceneDefinition, VideoCompositionProps, API types
    │   ├── utils/
    │   │   ├── audio.ts               # resolveRemotionAudioSrc & computeAudioEnvelope
    │   │   └── format.ts              # formatTimecode, formatDurationSeconds, formatBytes
    │   └── components/
    │       ├── StudioWorkspace.tsx    # Top bar, project switcher, stage + inspector state orchestration
    │       ├── VideoStage.tsx         # Adaptive-aspect Remotion Player + MP4 preview + transport scrubber
    │       ├── TimelinePanel.tsx      # Dynamic scene storyboard list & frame seek controls
    │       ├── RenderExportPanel.tsx  # MP4 render trigger, cancel, progress, logs, ffprobe verification
    │       ├── AudioPanel.tsx         # Local audio library, upload/delete, gain, fade-in/fade-out controls
    │       └── AssetManagerPanel.tsx  # Local public/assets uploader, copier, and manager
    └── projects/                      # B. Generated Video Projects (Gemini Creative Space)
        ├── index.ts                   # Exports VIDEO_PROJECTS & DEFAULT_PROJECT_ID
        └── motion-maker-reel/         # Initial 16:9 studio reference reel
            ├── meta.ts                # Pure metadata (id, dimensions, fps, duration, scenes)
            ├── Video.tsx              # Root Remotion composition
            ├── index.ts               # Exports VideoProjectDefinition
            └── components/            # Project-specific 3D, Canvas, and Scene components
```

---

## Data Flow & Preview-to-Render Parity

1. **Project Registration**:
   - Every project exports a `VideoProjectDefinition` from `src/projects/<slug>/index.ts` and is listed in `src/projects/index.ts`.
   - `src/Root.tsx` maps over `VIDEO_PROJECTS` to create Remotion `<Composition>` entries.
   - `StudioWorkspace.tsx` reads `VIDEO_PROJECTS` to populate the project selector, adaptive aspect-ratio viewport, and storyboard scenes.
2. **Unified Composition Props**:
   - Both `<Player>` (client live preview) and `scripts/render-video.ts` (server MP4 render) pass the exact same `VideoCompositionProps`:
     - `audioSrc`
     - `audioVolume`
     - `enableAudio`
     - `fadeInFrames`
     - `fadeOutFrames`
3. **Backend API (`server.ts`)**:
   - `GET /api/system/capabilities` — Checks Node version, `ffmpeg`, `ffprobe`, and Remotion browser readiness.
   - `GET /api/video/status?output=<file.mp4>` — Checks `out/<file.mp4>`, runs `ffprobe`, and returns current render state.
   - `POST /api/video/render` — Validates inputs and spawns `scripts/render-video.ts` with `MOTION_MAKER_*` env vars.
   - `POST /api/video/cancel` — Sends `SIGTERM` to an active render job.
   - `GET /api/video/stream?output=<file.mp4>` — Streams rendered MP4 with HTTP `Range` (`206 Partial Content`) support.
   - `GET /api/video/download?output=<file.mp4>` — Downloads rendered MP4.
   - `GET /api/audio/tracks`, `POST /api/audio/upload`, `DELETE /api/audio/:name` — Confined to `public/audio/` (20 MB limit).
   - `GET /api/assets`, `POST /api/assets/upload`, `DELETE /api/assets/:name` — Confined to `public/assets/` (25 MB limit).

---

## Security & Runtime Boundaries

- All file routes (`out/`, `public/audio/`, `public/assets/`) enforce strict filename allowlists and `path.resolve` boundary checks (`resolved.startsWith(baseDir + path.sep)`).
- Upload payloads enforce strict extension allowlists and decoded byte size caps.
- `server.ts` does not import `.tsx` or React modules, allowing both `tsx server.ts` (dev) and `node server.ts` (Node 22 prod) execution.
- Render spawning uses `shell: false` and validated regex arguments.
