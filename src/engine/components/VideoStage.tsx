import React from 'react';
import {Player, type PlayerRef} from '@remotion/player';
import {
  Film,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {VideoCompositionProps, VideoProjectDefinition, VideoStatusResponse} from '../types';
import {formatTimecode} from '../utils/format';

interface VideoStageProps {
  project: VideoProjectDefinition;
  playerRef: React.RefObject<PlayerRef | null>;
  viewMode: 'player' | 'mp4';
  currentFrame: number;
  isPlaying: boolean;
  loop: boolean;
  audioEnabled: boolean;
  inputProps: VideoCompositionProps;
  status: VideoStatusResponse | null;
  onTogglePlay: () => void;
  onSeek: (frame: number) => void;
  onToggleLoop: () => void;
  onToggleAudio: () => void;
  onSwitchToPlayer: () => void;
}

const PLAYER_STYLE: React.CSSProperties = {
  width: '100%',
  height: '100%',
};

export const VideoStage: React.FC<VideoStageProps> = ({
  project,
  playerRef,
  viewMode,
  currentFrame,
  isPlaying,
  loop,
  audioEnabled,
  inputProps,
  status,
  onTogglePlay,
  onSeek,
  onToggleLoop,
  onToggleAudio,
  onSwitchToPlayer,
}) => {
  const mp4Ready = Boolean(status?.exists && status.sizeBytes > 10000);
  const isPortrait = project.height > project.width;
  const maxStageWidth = isPortrait ? 380 : project.width === project.height ? 520 : 840;
  const playheadPct =
    project.durationInFrames > 1
      ? (currentFrame / (project.durationInFrames - 1)) * 100
      : 0;

  return (
    <section className="flex flex-col items-center w-full">
      {/* Cinema Frame */}
      <div
        className="w-full bg-[#050505] border border-[#242424] rounded-lg overflow-hidden relative flex items-center justify-center"
        style={{
          maxWidth: maxStageWidth,
          aspectRatio: `${project.width} / ${project.height}`,
          maxHeight: '64vh',
        }}
      >
        {viewMode === 'player' ? (
          <Player
            key={project.id}
            ref={playerRef}
            component={project.component}
            compositionWidth={project.width}
            compositionHeight={project.height}
            durationInFrames={project.durationInFrames}
            fps={project.fps}
            inputProps={inputProps}
            style={PLAYER_STYLE}
            loop={loop}
            acknowledgeRemotionLicense
          />
        ) : mp4Ready ? (
          <video
            key={`${project.outputFileName}-${status?.updatedAt ?? 'mp4'}`}
            src={`/api/video/stream?output=${encodeURIComponent(project.outputFileName)}&t=${encodeURIComponent(status?.updatedAt ?? '')}`}
            controls
            playsInline
            className="w-full h-full object-contain bg-[#050505]"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center px-6 text-center gap-3">
            <Film className="w-8 h-8 text-[#71717A]" />
            <p className="text-sm font-medium text-white">
              {status?.render.inProgress
                ? `Rendering MP4 (${status.render.progress}%)`
                : 'Rendered MP4 not available yet'}
            </p>
            <p className="text-xs text-[#A1A1AA] max-w-xs">
              Preview the live Remotion composition or start an MP4 render from the Render panel.
            </p>
            <button
              type="button"
              onClick={onSwitchToPlayer}
              className="mt-1 px-3.5 py-1.5 rounded-md bg-[#181818] hover:bg-[#242424] border border-[#2A2A2A] text-xs font-medium text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              Open Live Composition
            </button>
          </div>
        )}
      </div>

      {/* Transport & Timeline Strip */}
      {viewMode === 'player' && (
        <div
          className="w-full mt-4 bg-[#111111] border border-[#242424] rounded-lg p-3.5 flex flex-col gap-3"
          style={{maxWidth: maxStageWidth}}
        >
          {/* Transport Buttons & Timecode */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onTogglePlay}
                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-md bg-[#8B5CF6] hover:bg-[#7C3AED] text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isPlaying ? 'Pause' : 'Play'}</span>
              </button>

              <button
                type="button"
                onClick={() => onSeek(0)}
                aria-label="Jump to start"
                title="Jump to start"
                className="p-1.5 rounded-md bg-[#181818] hover:bg-[#242424] border border-[#262626] text-[#A1A1AA] hover:text-white transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => onSeek(Math.max(0, currentFrame - 1))}
                aria-label="Previous frame"
                title="Previous frame"
                className="p-1.5 rounded-md bg-[#181818] hover:bg-[#242424] border border-[#262626] text-[#A1A1AA] hover:text-white transition-colors cursor-pointer"
              >
                <SkipBack className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() =>
                  onSeek(Math.min(project.durationInFrames - 1, currentFrame + 1))
                }
                aria-label="Next frame"
                title="Next frame"
                className="p-1.5 rounded-md bg-[#181818] hover:bg-[#242424] border border-[#262626] text-[#A1A1AA] hover:text-white transition-colors cursor-pointer"
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="text-xs font-mono tabular-nums text-[#E4E4E7]">
              {formatTimecode(currentFrame, project.fps)}{' '}
              <span className="text-[#71717A]">
                / {formatTimecode(project.durationInFrames, project.fps)} · {currentFrame}/
                {project.durationInFrames}f
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onToggleLoop}
                aria-label={loop ? 'Disable loop' : 'Enable loop'}
                title={loop ? 'Loop enabled' : 'Loop disabled'}
                className={`p-1.5 rounded-md border transition-colors cursor-pointer ${
                  loop
                    ? 'bg-[#8B5CF6]/15 border-[#8B5CF6]/50 text-[#C4B5FD]'
                    : 'bg-[#181818] border-[#262626] text-[#71717A] hover:text-white'
                }`}
              >
                <Repeat className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={onToggleAudio}
                aria-label={audioEnabled ? 'Mute audio' : 'Unmute audio'}
                title={audioEnabled ? 'Mute audio' : 'Unmute audio'}
                className={`p-1.5 rounded-md border transition-colors cursor-pointer ${
                  audioEnabled
                    ? 'bg-[#181818] border-[#262626] text-[#E4E4E7] hover:text-white'
                    : 'bg-[#181818] border-[#262626] text-[#71717A] hover:text-white'
                }`}
              >
                {audioEnabled ? (
                  <Volume2 className="w-3.5 h-3.5" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* Scene Segment Timeline Bar */}
          {project.scenes.length > 0 && (
            <div className="relative flex w-full h-5 rounded bg-[#181818] border border-[#242424] overflow-hidden">
              {project.scenes.map((scene, idx) => {
                const widthPct = (scene.durationInFrames / project.durationInFrames) * 100;
                const isActive =
                  currentFrame >= scene.fromFrame &&
                  currentFrame < scene.fromFrame + scene.durationInFrames;
                return (
                  <button
                    key={scene.id}
                    type="button"
                    onClick={() => onSeek(scene.fromFrame)}
                    title={`${scene.title} (${formatTimecode(scene.fromFrame, project.fps)})`}
                    style={{width: `${widthPct}%`}}
                    className={`h-full px-2 text-left text-[10px] font-mono truncate transition-colors cursor-pointer ${
                      idx > 0 ? 'border-l border-[#242424]' : ''
                    } ${
                      isActive
                        ? 'bg-[#8B5CF6]/20 text-white'
                        : 'text-[#A1A1AA] hover:bg-[#202020] hover:text-white'
                    }`}
                  >
                    {scene.title}
                  </button>
                );
              })}

              {/* Live Playhead Needle */}
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-[#8B5CF6] pointer-events-none"
                style={{left: `${playheadPct}%`}}
              />
            </div>
          )}

          {/* Frame Scrubber */}
          <input
            type="range"
            min={0}
            max={Math.max(0, project.durationInFrames - 1)}
            value={Math.min(currentFrame, Math.max(0, project.durationInFrames - 1))}
            onChange={(e) => onSeek(Number(e.target.value))}
            aria-label="Timeline frame scrubber"
            className="w-full accent-[#8B5CF6] cursor-pointer h-1.5"
          />
        </div>
      )}
    </section>
  );
};
