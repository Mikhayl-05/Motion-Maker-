import React from 'react';
import {Download, Film, RefreshCw, Square} from 'lucide-react';
import type {SystemCapabilities, VideoProjectDefinition, VideoStatusResponse} from '../types';
import {formatBytes} from '../utils/format';

interface RenderExportPanelProps {
  project: VideoProjectDefinition;
  status: VideoStatusResponse | null;
  capabilities: SystemCapabilities | null;
  onTriggerRender: () => void;
  onCancelRender: () => void;
  onPreviewMp4: () => void;
}

export const RenderExportPanel: React.FC<RenderExportPanelProps> = ({
  project,
  status,
  capabilities,
  onTriggerRender,
  onCancelRender,
  onPreviewMp4,
}) => {
  const mp4Ready = Boolean(status?.exists && status.sizeBytes > 10000);
  const probe = status?.probe;
  const rendering = Boolean(status?.render.inProgress);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2
            className="text-sm font-semibold text-white"
            style={{fontFamily: "'Outfit', sans-serif"}}
          >
            Render & MP4 Export
          </h2>
          <p className="text-xs text-[#A1A1AA] mt-0.5">
            {mp4Ready ? 'Verified H.264 master ready' : rendering ? 'Rendering in progress' : 'Ready to render'}
          </p>
        </div>

        <span className="text-[11px] font-mono text-[#71717A]">
          {project.id}
        </span>
      </div>

      <dl className="grid grid-cols-2 gap-y-3 gap-x-4 text-xs bg-[#161616] border border-[#242424] rounded-md p-3.5">
        <div>
          <dt className="text-[#71717A]">Output File</dt>
          <dd className="font-mono text-white mt-0.5 truncate">{project.outputFileName}</dd>
        </div>
        <div>
          <dt className="text-[#71717A]">File Size</dt>
          <dd className="font-mono tabular-nums text-white mt-0.5">
            {status ? formatBytes(status.sizeBytes) : 'Checking...'}
          </dd>
        </div>
        <div>
          <dt className="text-[#71717A]">Resolution & Rate</dt>
          <dd className="font-mono tabular-nums text-white mt-0.5">
            {probe
              ? `${probe.width}×${probe.height} @ ${probe.fps} fps`
              : `${project.width}×${project.height} @ ${project.fps} fps`}
          </dd>
        </div>
        <div>
          <dt className="text-[#71717A]">Codec & Audio</dt>
          <dd className="font-mono text-white mt-0.5">
            {probe
              ? `${probe.codec.toUpperCase()} / ${(probe.audioCodec ?? 'none').toUpperCase()}`
              : 'H264 / AAC'}
          </dd>
        </div>
      </dl>

      {capabilities && (
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[#71717A]">
          <span>Node {capabilities.nodeVersion}</span>
          <span aria-hidden="true">·</span>
          <span>FFmpeg {capabilities.ffmpegAvailable ? 'available' : 'missing'}</span>
          <span aria-hidden="true">·</span>
          <span>FFprobe {capabilities.ffprobeAvailable ? 'available' : 'missing'}</span>
        </div>
      )}

      {rendering && status?.render && (
        <div className="flex flex-col gap-2 bg-[#161616] border border-[#242424] rounded-md p-3">
          <div className="flex justify-between text-xs font-mono tabular-nums text-[#E4E4E7]">
            <span>{status.render.message}</span>
            <span>{status.render.progress}%</span>
          </div>
          <div className="h-1.5 bg-[#242424] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#8B5CF6] transition-all duration-300"
              style={{width: `${status.render.progress}%`}}
            />
          </div>
          {status.render.totalFrames > 0 && (
            <div className="text-[11px] font-mono tabular-nums text-[#71717A]">
              Frames rendered: {status.render.renderedFrames}/{status.render.totalFrames} · Encoded:{' '}
              {status.render.encodedFrames}/{status.render.totalFrames}
            </div>
          )}
        </div>
      )}

      {status?.render.error && (
        <p className="text-xs text-red-400 bg-red-950/30 border border-red-900/50 rounded-md p-2.5">
          {status.render.error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        {!rendering ? (
          <button
            type="button"
            onClick={onTriggerRender}
            disabled={capabilities ? !capabilities.renderSupported : false}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#8B5CF6] hover:bg-[#7C3AED] text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{mp4Ready ? 'Re-render MP4' : 'Render MP4'}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onCancelRender}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#181818] hover:bg-[#242424] border border-[#303030] text-xs font-medium text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <Square className="w-3.5 h-3.5" />
            <span>Cancel Render</span>
          </button>
        )}

        {mp4Ready && (
          <>
            <button
              type="button"
              onClick={onPreviewMp4}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md bg-[#181818] hover:bg-[#242424] border border-[#262626] text-xs font-medium text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <Film className="w-3.5 h-3.5" />
              <span>Preview MP4</span>
            </button>

            <a
              href={`/api/video/download?output=${encodeURIComponent(project.outputFileName)}`}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md bg-[#181818] hover:bg-[#242424] border border-[#262626] text-xs font-medium text-white transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download</span>
            </a>
          </>
        )}
      </div>

      {status?.render.logs && status.render.logs.length > 0 && (
        <div className="border-t border-[#242424] pt-3">
          <div className="text-[11px] font-medium text-[#71717A] mb-1.5">Render Output</div>
          <pre className="max-h-36 overflow-y-auto bg-[#0A0A0A] border border-[#202020] rounded p-2.5 text-[10px] font-mono text-[#A1A1AA] whitespace-pre-wrap">
            {status.render.logs.slice(-10).join('\n')}
          </pre>
        </div>
      )}
    </div>
  );
};
