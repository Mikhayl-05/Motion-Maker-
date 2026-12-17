import React from 'react';
import type {VideoProjectDefinition} from '../types';
import {formatDurationSeconds, formatTimecode} from '../utils/format';

interface TimelinePanelProps {
  project: VideoProjectDefinition;
  currentFrame: number;
  onSeek: (frame: number) => void;
}

export const TimelinePanel: React.FC<TimelinePanelProps> = ({
  project,
  currentFrame,
  onSeek,
}) => {
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2
          className="text-sm font-semibold text-white"
          style={{fontFamily: "'Outfit', sans-serif"}}
        >
          Project Brief & Sequence
        </h2>
        <p className="mt-1.5 text-xs leading-relaxed text-[#A1A1AA]">{project.description}</p>
        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] font-mono tabular-nums text-[#71717A]">
          <span>{project.aspectRatio}</span>
          <span aria-hidden="true">·</span>
          <span>
            {project.width}×{project.height}
          </span>
          <span aria-hidden="true">·</span>
          <span>{project.fps} fps</span>
          <span aria-hidden="true">·</span>
          <span>{formatDurationSeconds(project.durationInFrames, project.fps)}</span>
          <span aria-hidden="true">·</span>
          <span>{project.scenes.length} scenes</span>
        </div>
      </div>

      <div className="border-t border-[#242424] pt-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-medium text-[#E4E4E7]">Storyboard Scenes</h3>
          <span className="text-[11px] font-mono tabular-nums text-[#71717A]">
            Click scene to seek
          </span>
        </div>

        {project.scenes.length === 0 ? (
          <p className="text-xs text-[#71717A]">
            No scene markers registered for this composition.
          </p>
        ) : (
          <div className="flex flex-col divide-y divide-[#202020]">
            {project.scenes.map((scene, idx) => {
              const endFrame = scene.fromFrame + scene.durationInFrames;
              const isCurrent = currentFrame >= scene.fromFrame && currentFrame < endFrame;
              const sceneProgress = isCurrent
                ? Math.min(
                    100,
                    Math.max(0, ((currentFrame - scene.fromFrame) / scene.durationInFrames) * 100),
                  )
                : currentFrame >= endFrame
                  ? 100
                  : 0;

              return (
                <button
                  key={scene.id}
                  type="button"
                  onClick={() => onSeek(scene.fromFrame)}
                  className={`py-3 px-2.5 -mx-2.5 rounded-md text-left transition-colors cursor-pointer ${
                    isCurrent ? 'bg-[#181818]' : 'hover:bg-[#151515]'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-xs font-medium text-white">
                      {String(idx + 1).padStart(2, '0')}. {scene.title}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-[#A1A1AA] shrink-0">
                      {formatTimecode(scene.fromFrame, project.fps)} –{' '}
                      {formatTimecode(endFrame, project.fps)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#A1A1AA] leading-relaxed">
                    {scene.description}
                  </p>
                  <div className="mt-2 flex items-center justify-between gap-3">
                    <div className="flex-1 h-1 bg-[#1E1E1E] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#8B5CF6] transition-all duration-150"
                        style={{width: `${sceneProgress}%`}}
                      />
                    </div>
                    <span className="text-[10px] font-mono tabular-nums text-[#71717A] shrink-0">
                      {scene.durationInFrames}f (
                      {formatDurationSeconds(scene.durationInFrames, project.fps)})
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
