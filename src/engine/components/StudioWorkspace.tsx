import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import type {PlayerRef} from '@remotion/player';
import {Download, Play} from 'lucide-react';
import {DEFAULT_PROJECT_ID, VIDEO_PROJECTS, getVideoProjectById} from '../../projects';
import type {
  AssetItem,
  AudioTrackItem,
  RenderOptions,
  SystemCapabilities,
  VideoCompositionProps,
  VideoStatusResponse,
} from '../types';
import {formatDurationSeconds} from '../utils/format';
import {VideoStage} from './VideoStage';
import {TimelinePanel} from './TimelinePanel';
import {RenderExportPanel} from './RenderExportPanel';
import {AudioPanel} from './AudioPanel';
import {AssetManagerPanel} from './AssetManagerPanel';

type InspectorTab = 'scenes' | 'render' | 'audio' | 'assets';

export const StudioWorkspace: React.FC = () => {
  const playerRef = useRef<PlayerRef>(null);

  const [selectedProjectId, setSelectedProjectId] = useState<string>(DEFAULT_PROJECT_ID);
  const project = useMemo(() => getVideoProjectById(selectedProjectId), [selectedProjectId]);

  const [viewMode, setViewMode] = useState<'player' | 'mp4'>('player');
  const [activeTab, setActiveTab] = useState<InspectorTab>('scenes');
  const [currentFrame, setCurrentFrame] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loop, setLoop] = useState(true);

  const [audioEnabled, setAudioEnabled] = useState(true);
  const [audioVolume, setAudioVolume] = useState<number>(project.defaultAudioVolume);
  const [selectedAudioSrc, setSelectedAudioSrc] = useState<string>(project.defaultAudioSrc);
  const [fadeInFrames, setFadeInFrames] = useState<number>(project.defaultFadeInFrames);
  const [fadeOutFrames, setFadeOutFrames] = useState<number>(project.defaultFadeOutFrames);

  const [tracks, setTracks] = useState<AudioTrackItem[]>([]);
  const [assets, setAssets] = useState<AssetItem[]>([]);
  const [status, setStatus] = useState<VideoStatusResponse | null>(null);
  const [capabilities, setCapabilities] = useState<SystemCapabilities | null>(null);
  const [renderOptions, setRenderOptions] = useState<RenderOptions>(() => {
    const defaults: RenderOptions = {
      gpuMode: 'auto',
      glRenderer: 'auto',
      hardwareAcceleration: 'auto',
      encoderHint: 'auto',
      concurrency: 'auto',
      qualityPreset: 'default',
    };
    try {
      const saved = window.localStorage.getItem('mm-render-options');
      if (saved) {
        return {...defaults, ...(JSON.parse(saved) as Partial<RenderOptions>)};
      }
    } catch {
      // ignore localStorage read failure
    }
    return defaults;
  });

  const handleRenderOptionsChange = useCallback((next: RenderOptions) => {
    setRenderOptions(next);
    try {
      window.localStorage.setItem('mm-render-options', JSON.stringify(next));
    } catch {
      // ignore localStorage write failure
    }
  }, []);

  // Sync audio defaults when switching active project
  useEffect(() => {
    setCurrentFrame(0);
    setIsPlaying(false);
    setSelectedAudioSrc(project.defaultAudioSrc);
    setAudioVolume(project.defaultAudioVolume);
    setFadeInFrames(project.defaultFadeInFrames);
    setFadeOutFrames(project.defaultFadeOutFrames);
  }, [project]);

  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/video/status?output=${encodeURIComponent(project.outputFileName)}`,
      );
      if (res.ok) {
        const data = (await res.json()) as VideoStatusResponse;
        setStatus(data);
      }
    } catch {
      // ignore transient polling error
    }
  }, [project.outputFileName]);

  const fetchTracks = useCallback(async () => {
    try {
      const res = await fetch('/api/audio/tracks');
      if (res.ok) {
        const data = (await res.json()) as {tracks: AudioTrackItem[]};
        setTracks(data.tracks);
      }
    } catch {
      // ignore
    }
  }, []);

  const fetchAssets = useCallback(async () => {
    try {
      const res = await fetch('/api/assets');
      if (res.ok) {
        const data = (await res.json()) as {assets: AssetItem[]};
        setAssets(data.assets);
      }
    } catch {
      // ignore
    }
  }, []);

  const fetchCapabilities = useCallback(async () => {
    try {
      const res = await fetch('/api/system/capabilities');
      if (res.ok) {
        const data = (await res.json()) as SystemCapabilities;
        setCapabilities(data);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    fetchStatus();
    fetchTracks();
    fetchAssets();
    fetchCapabilities();
  }, [fetchStatus, fetchTracks, fetchAssets, fetchCapabilities]);

  useEffect(() => {
    const intervalMs = status?.render.inProgress ? 1200 : 5000;
    const id = window.setInterval(fetchStatus, intervalMs);
    return () => window.clearInterval(id);
  }, [fetchStatus, status?.render.inProgress]);

  useEffect(() => {
    const player = playerRef.current;
    if (!player || viewMode !== 'player') return;

    const onFrame = (e: {detail: {frame: number}}) => {
      const next = e.detail.frame;
      setCurrentFrame((prev) => (prev === next ? prev : next));
    };
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);

    player.addEventListener('frameupdate', onFrame);
    player.addEventListener('play', onPlay);
    player.addEventListener('pause', onPause);

    return () => {
      player.removeEventListener('frameupdate', onFrame);
      player.removeEventListener('play', onPlay);
      player.removeEventListener('pause', onPause);
    };
  }, [viewMode, project.id]);

  const playerInputProps: VideoCompositionProps = useMemo(
    () => ({
      audioSrc: selectedAudioSrc,
      audioVolume,
      enableAudio: audioEnabled,
      fadeInFrames,
      fadeOutFrames,
    }),
    [selectedAudioSrc, audioVolume, audioEnabled, fadeInFrames, fadeOutFrames],
  );

  const seekToFrame = (frame: number) => {
    const clamped = Math.max(0, Math.min(project.durationInFrames - 1, Math.round(frame)));
    setViewMode('player');
    setCurrentFrame(clamped);
    window.requestAnimationFrame(() => {
      playerRef.current?.seekTo(clamped);
    });
  };

  const togglePlay = () => {
    const player = playerRef.current;
    if (!player) return;
    if (isPlaying) player.pause();
    else player.play();
  };

  const triggerRender = async () => {
    setActiveTab('render');
    try {
      const res = await fetch('/api/video/render', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          compositionId: project.id,
          outputFileName: project.outputFileName,
          audioSrc: selectedAudioSrc,
          audioVolume,
          enableAudio: audioEnabled,
          fadeInFrames,
          fadeOutFrames,
          gpuMode: renderOptions.gpuMode,
          glRenderer: renderOptions.glRenderer,
          hardwareAcceleration: renderOptions.hardwareAcceleration,
          encoderHint: renderOptions.encoderHint,
          concurrency: renderOptions.concurrency,
          qualityPreset: renderOptions.qualityPreset,
        }),
      });
      if (res.ok) {
        await fetchStatus();
      }
    } catch {
      // ignore
    }
  };

  const cancelRender = async () => {
    try {
      await fetch('/api/video/cancel', {method: 'POST'});
      await fetchStatus();
    } catch {
      // ignore
    }
  };

  const mp4Ready = Boolean(status?.exists && status.sizeBytes > 10000);
  const navScenes = project.scenes.slice(0, 5);

  return (
    <div className="min-h-screen bg-[#080808] text-white flex flex-col">
      {/* Three-Zone Top Bar */}
      <header className="h-14 px-6 lg:px-8 bg-[#0A0A0A] border-b border-[#242424] flex items-center justify-between gap-8 shrink-0">
        <a
          href="/"
          className="text-base font-semibold tracking-tight text-white whitespace-nowrap shrink-0"
          style={{fontFamily: "'Outfit', sans-serif"}}
        >
          Motion Maker
        </a>

        <nav className="hidden lg:flex items-center gap-6 text-xs font-medium text-[#A1A1AA]">
          {navScenes.map((scene) => {
            const isActive =
              currentFrame >= scene.fromFrame &&
              currentFrame < scene.fromFrame + scene.durationInFrames;
            return (
              <button
                key={scene.id}
                type="button"
                onClick={() => seekToFrame(scene.fromFrame)}
                className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 border-b ${
                  isActive
                    ? 'text-white border-[#8B5CF6]'
                    : 'border-transparent hover:text-white'
                }`}
              >
                {scene.title}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center shrink-0">
          {mp4Ready ? (
            <a
              href={`/api/video/download?output=${encodeURIComponent(project.outputFileName)}`}
              className="inline-flex items-center gap-2 px-4 py-1.5 rounded-md bg-[#8B5CF6] hover:bg-[#7C3AED] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download MP4</span>
            </a>
          ) : (
            <button
              type="button"
              onClick={triggerRender}
              disabled={Boolean(status?.render.inProgress)}
              className="inline-flex items-center gap-2 px-4 py-1.5 rounded-md bg-[#8B5CF6] hover:bg-[#7C3AED] text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{status?.render.inProgress ? `Rendering ${status.render.progress}%` : 'Render MP4'}</span>
            </button>
          )}
        </div>
      </header>

      {/* Workspace Bar */}
      <div className="px-6 lg:px-8 py-3 bg-[#0D0D0D] border-b border-[#202020] flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4 min-w-0">
          {VIDEO_PROJECTS.length > 1 ? (
            <select
              value={project.id}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              aria-label="Select video project"
              className="px-3 py-1.5 rounded-md bg-[#161616] border border-[#262626] text-xs font-medium text-white focus:outline-none focus:border-[#8B5CF6]"
            >
              {VIDEO_PROJECTS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          ) : (
            <h1
              className="text-sm font-semibold text-white truncate"
              style={{fontFamily: "'Outfit', sans-serif"}}
            >
              {project.title}
            </h1>
          )}

          <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-[#71717A]">
            <span>
              {project.width}×{project.height}
            </span>
            <span aria-hidden="true">·</span>
            <span>{project.aspectRatio}</span>
            <span aria-hidden="true">·</span>
            <span>{project.fps} fps</span>
            <span aria-hidden="true">·</span>
            <span>{formatDurationSeconds(project.durationInFrames, project.fps)}</span>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#141414] border border-[#242424] rounded-md shrink-0">
          <button
            type="button"
            onClick={() => setViewMode('player')}
            className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              viewMode === 'player'
                ? 'bg-[#222222] text-white'
                : 'text-[#A1A1AA] hover:text-white'
            }`}
          >
            Live Composition
          </button>
          <button
            type="button"
            onClick={() => setViewMode('mp4')}
            className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              viewMode === 'mp4'
                ? 'bg-[#222222] text-white'
                : 'text-[#A1A1AA] hover:text-white'
            }`}
          >
            Rendered MP4
          </button>
        </div>
      </div>

      {/* Main Studio Workspace */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-6 lg:px-8 py-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left/Center Viewport */}
        <div className="lg:col-span-7 xl:col-span-8 flex justify-center">
          <VideoStage
            project={project}
            playerRef={playerRef}
            viewMode={viewMode}
            currentFrame={currentFrame}
            isPlaying={isPlaying}
            loop={loop}
            audioEnabled={audioEnabled}
            inputProps={playerInputProps}
            status={status}
            onTogglePlay={togglePlay}
            onSeek={seekToFrame}
            onToggleLoop={() => setLoop((v) => !v)}
            onToggleAudio={() => setAudioEnabled((v) => !v)}
            onSwitchToPlayer={() => setViewMode('player')}
          />
        </div>

        {/* Right Studio Inspector */}
        <aside className="lg:col-span-5 xl:col-span-4 bg-[#111111] border border-[#242424] rounded-lg overflow-hidden">
          {/* Inspector Tabs */}
          <div className="grid grid-cols-4 border-b border-[#242424] bg-[#0E0E0E]">
            {(
              [
                {id: 'scenes', label: 'Scenes'},
                {id: 'render', label: 'Render'},
                {id: 'audio', label: 'Audio'},
                {id: 'assets', label: 'Assets'},
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`py-2.5 text-xs font-medium transition-colors cursor-pointer border-b-2 whitespace-nowrap ${
                    active
                      ? 'text-white border-[#8B5CF6] bg-[#141414]'
                      : 'text-[#A1A1AA] border-transparent hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="p-5">
            {activeTab === 'scenes' && (
              <TimelinePanel
                project={project}
                currentFrame={currentFrame}
                onSeek={seekToFrame}
              />
            )}

            {activeTab === 'render' && (
              <RenderExportPanel
                project={project}
                status={status}
                capabilities={capabilities}
                renderOptions={renderOptions}
                onRenderOptionsChange={handleRenderOptionsChange}
                onTriggerRender={triggerRender}
                onCancelRender={cancelRender}
                onPreviewMp4={() => setViewMode('mp4')}
              />
            )}

            {activeTab === 'audio' && (
              <AudioPanel
                tracks={tracks}
                selectedAudioSrc={selectedAudioSrc}
                audioEnabled={audioEnabled}
                audioVolume={audioVolume}
                fadeInFrames={fadeInFrames}
                fadeOutFrames={fadeOutFrames}
                maxFadeFrames={Math.floor(project.durationInFrames / 2)}
                onSelectTrack={setSelectedAudioSrc}
                onToggleAudio={() => setAudioEnabled((v) => !v)}
                onVolumeChange={setAudioVolume}
                onFadeInChange={setFadeInFrames}
                onFadeOutChange={setFadeOutFrames}
                onRefreshTracks={fetchTracks}
              />
            )}

            {activeTab === 'assets' && (
              <AssetManagerPanel assets={assets} onRefreshAssets={fetchAssets} />
            )}
          </div>
        </aside>
      </main>
    </div>
  );
};
