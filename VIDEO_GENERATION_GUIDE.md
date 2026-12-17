# Video Generation Guide — Motion Maker

This guide explains how to create any kind of video from scratch inside `src/projects/<slug>/`.

---

## 1. Scaffolding a New Video Project

Create `src/projects/<slug>/`:

1. **`meta.ts`** (pure data, no React/DOM imports):
```ts
import type {VideoProjectMeta} from '../../engine/types';

export const MY_VIDEO_META: VideoProjectMeta = {
  id: 'SpaceExploration45s', // /^[a-zA-Z0-9_-]{1,80}$/
  title: 'Space Exploration — 45s Cinematic',
  description: 'Cinematic 3D planetary flyby with atmospheric scattering and futuristic HUD typography.',
  aspectRatio: '16:9',
  width: 1920,
  height: 1080,
  fps: 30,
  durationInFrames: 1350, // 45s * 30fps
  outputFileName: 'SpaceExploration_16x9.mp4',
  defaultAudioSrc: 'audio/space_exploration.wav',
  defaultAudioVolume: 0.9,
  defaultFadeInFrames: 15,
  defaultFadeOutFrames: 45,
  scenes: [
    {
      id: 'orbit-ignition',
      title: 'Orbit Ignition',
      description: 'Deep space starfield reveal and atmospheric horizon.',
      fromFrame: 0,
      durationInFrames: 300,
    },
    // Add all scenes covering [0 .. durationInFrames)
  ],
};
```

2. **`Video.tsx`** (root Remotion component):
```tsx
import React, {useCallback, useMemo} from 'react';
import {AbsoluteFill, Audio, Sequence, useVideoConfig} from 'remotion';
import type {VideoCompositionProps} from '../../engine/types';
import {computeAudioEnvelope, resolveRemotionAudioSrc} from '../../engine/utils/audio';
import {MY_VIDEO_META} from './meta';

export const MyVideo: React.FC<VideoCompositionProps> = ({
  audioSrc = MY_VIDEO_META.defaultAudioSrc,
  audioVolume = MY_VIDEO_META.defaultAudioVolume,
  enableAudio = true,
  fadeInFrames = MY_VIDEO_META.defaultFadeInFrames,
  fadeOutFrames = MY_VIDEO_META.defaultFadeOutFrames,
}) => {
  const {durationInFrames} = useVideoConfig();

  const resolvedAudioSrc = useMemo(
    () => (audioSrc ? resolveRemotionAudioSrc(audioSrc) : ''),
    [audioSrc],
  );

  const volumeEnvelope = useCallback(
    (frame: number) =>
      computeAudioEnvelope(frame, durationInFrames, audioVolume, fadeInFrames, fadeOutFrames),
    [durationInFrames, audioVolume, fadeInFrames, fadeOutFrames],
  );

  return (
    <AbsoluteFill style={{backgroundColor: '#000000', overflow: 'hidden'}}>
      {/* Bespoke visual layers and <Sequence> scenes */}
      {enableAudio && resolvedAudioSrc && <Audio src={resolvedAudioSrc} volume={volumeEnvelope} />}
    </AbsoluteFill>
  );
};
```

3. **`index.ts`**:
```ts
import type {VideoProjectDefinition} from '../../engine/types';
import {MY_VIDEO_META} from './meta';
import {MyVideo} from './Video';

export const myVideoProject: VideoProjectDefinition = {
  ...MY_VIDEO_META,
  component: MyVideo,
};
```

4. **Register in `src/projects/index.ts`**:
Import `myVideoProject`, add it to `VIDEO_PROJECTS`, and update `DEFAULT_PROJECT_ID = myVideoProject.id` so it opens immediately in the workspace.

---

## 2. Aspect Ratio & Resolution Presets

- **16:9 Widescreen HD/4K**: `1920 × 1080` (or `1280 × 720` for faster 3D renders)
- **9:16 Vertical Reels/Shorts**: `1080 × 1920`
- **1:1 Square Social**: `1080 × 1080`
- **4:5 Editorial Portrait**: `1080 × 1350`
- **21:9 Cinema Scope**: `2560 × 1080`

`VideoStage` automatically adapts its viewport aspect ratio to any `width × height`.

---

## 3. Visual Technologies Available

- **3D Worlds & Shaders**: `@remotion/three` (`<ThreeCanvas>`) + `three` + `@react-three/fiber`.
  - Use `dpr={1}` and `gl={{ antialias: true, alpha: true, toneMapping: THREE.ACESFilmicToneMapping }}` for reliable SwiftShader/SwANGLE headless rendering.
  - Dispose geometries/materials/renderTargets in `useEffect` cleanup.
  - Compute camera positions, shader uniforms (`uTime`), and object transforms strictly from `useCurrentFrame()` — **never** `useFrame` delta accumulation!
- **Procedural 2D / Physics / Starfields**: HTML5 `<canvas>` with `useCurrentFrame()` computing positions analytically or via deterministic seeded PRNG (`createSeededRandom` in `src/utils/random.ts`).
- **Kinetic Typography & Motion Graphics**: Remotion `interpolate()` and `spring()` combined with inline SVG paths (`strokeDashoffset` line drawing), CSS clip-paths, and layered typography.

---

## 4. Generating Bespoke Soundtracks

Use `synthesizeWavFromSpec(outputPath, spec)` from `scripts/generate-audio.ts` to write a stereo 48 kHz 16-bit PCM WAV file into `public/audio/<name>.wav` synced to exact scene transition timestamps (`impactsSec`, `chords`, `chimes`, `pulseWindowSec`), or write a custom Node script for specialized SFX (risers, drones, percussive hits).

---

## 5. Verification Checklist

1. Run `npm run lint` (`tsc --noEmit`) — must pass with 0 errors.
2. Run `npm run build` (`vite build`) — must succeed.
3. Click **Render MP4** in the studio UI or run:
   ```bash
   MOTION_MAKER_COMPOSITION_ID=SpaceExploration45s npm run render:video
   ```
   Verify `out/<outputFileName>` is playable and verified by `ffprobe`.
