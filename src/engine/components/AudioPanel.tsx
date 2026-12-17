import React, {useRef, useState} from 'react';
import {Trash2, Upload, Volume2, VolumeX} from 'lucide-react';
import type {AudioTrackItem} from '../types';
import {formatBytes} from '../utils/format';

interface AudioPanelProps {
  tracks: AudioTrackItem[];
  selectedAudioSrc: string;
  audioEnabled: boolean;
  audioVolume: number;
  fadeInFrames: number;
  fadeOutFrames: number;
  maxFadeFrames: number;
  onSelectTrack: (relativePath: string) => void;
  onToggleAudio: () => void;
  onVolumeChange: (vol: number) => void;
  onFadeInChange: (frames: number) => void;
  onFadeOutChange: (frames: number) => void;
  onRefreshTracks: () => Promise<void>;
}

export const AudioPanel: React.FC<AudioPanelProps> = ({
  tracks,
  selectedAudioSrc,
  audioEnabled,
  audioVolume,
  fadeInFrames,
  fadeOutFrames,
  maxFadeFrames,
  onSelectTrack,
  onToggleAudio,
  onVolumeChange,
  onFadeInChange,
  onFadeOutChange,
  onRefreshTracks,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > 20 * 1024 * 1024) {
      setStatusMessage('Audio file exceeds 20 MB limit.');
      return;
    }

    setUploading(true);
    setStatusMessage(`Uploading ${file.name}...`);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const result = typeof reader.result === 'string' ? reader.result : '';
        const res = await fetch('/api/audio/upload', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({filename: file.name, dataBase64: result}),
        });
        if (res.ok) {
          const uploaded = (await res.json()) as {relativePath: string; name: string};
          onSelectTrack(uploaded.relativePath);
          setStatusMessage(`Loaded ${uploaded.name}`);
          await onRefreshTracks();
        } else {
          const err = (await res.json().catch(() => ({}))) as {error?: string};
          setStatusMessage(err.error ?? 'Upload failed');
        }
      } catch {
        setStatusMessage('Upload failed');
      } finally {
        setUploading(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDelete = async (trackName: string, relativePath: string) => {
    try {
      const res = await fetch(`/api/audio/${encodeURIComponent(trackName)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        if (selectedAudioSrc === relativePath) {
          onSelectTrack('');
        }
        setStatusMessage(`Removed ${trackName}`);
        await onRefreshTracks();
      }
    } catch {
      setStatusMessage('Failed to delete track');
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2
            className="text-sm font-semibold text-white"
            style={{fontFamily: "'Outfit', sans-serif"}}
          >
            Audio & Mix
          </h2>
          <p className="text-xs text-[#A1A1AA] mt-0.5">
            Synced identically across Live Preview and MP4 Render.
          </p>
        </div>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#181818] hover:bg-[#222222] border border-[#262626] text-xs font-medium text-white transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Upload className="w-3.5 h-3.5" />
          <span>Upload Audio</span>
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept=".wav,.mp3,.ogg,.m4a,.aac"
          onChange={handleUpload}
          className="hidden"
        />
      </div>

      {/* Track Selector */}
      <div className="flex flex-col gap-2">
        <label htmlFor="audio-track-select" className="text-xs text-[#A1A1AA]">
          Active Soundtrack
        </label>
        <select
          id="audio-track-select"
          value={selectedAudioSrc}
          onChange={(e) => onSelectTrack(e.target.value)}
          className="w-full px-3 py-2 rounded-md bg-[#181818] border border-[#262626] text-xs text-white focus:outline-none focus:border-[#8B5CF6]"
        >
          <option value="">Silent (No Audio Track)</option>
          {tracks.map((track) => (
            <option key={track.relativePath} value={track.relativePath}>
              {track.name} ({formatBytes(track.sizeBytes)})
            </option>
          ))}
        </select>
      </div>

      {/* Audio Toggle & Gain */}
      <div className="border-t border-[#242424] pt-4 flex flex-col gap-3.5">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-[#E4E4E7]">Audio Output</span>
          <button
            type="button"
            onClick={onToggleAudio}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              audioEnabled
                ? 'bg-[#181818] border-[#262626] text-white'
                : 'bg-[#141414] border-[#242424] text-[#71717A]'
            }`}
          >
            {audioEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span>{audioEnabled ? 'Enabled' : 'Muted'}</span>
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 text-xs">
          <span className="text-[#A1A1AA] w-24 shrink-0">Master Gain</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={audioVolume}
            onChange={(e) => onVolumeChange(Number(e.target.value))}
            className="flex-1 accent-[#8B5CF6] cursor-pointer"
          />
          <span className="font-mono tabular-nums text-white w-11 text-right">
            {Math.round(audioVolume * 100)}%
          </span>
        </div>

        <div className="flex items-center justify-between gap-3 text-xs">
          <span className="text-[#A1A1AA] w-24 shrink-0">Fade In</span>
          <input
            type="range"
            min={0}
            max={Math.min(180, maxFadeFrames)}
            step={1}
            value={fadeInFrames}
            onChange={(e) => onFadeInChange(Number(e.target.value))}
            className="flex-1 accent-[#8B5CF6] cursor-pointer"
          />
          <span className="font-mono tabular-nums text-white w-11 text-right">
            {fadeInFrames}f
          </span>
        </div>

        <div className="flex items-center justify-between gap-3 text-xs">
          <span className="text-[#A1A1AA] w-24 shrink-0">Fade Out</span>
          <input
            type="range"
            min={0}
            max={Math.min(180, maxFadeFrames)}
            step={1}
            value={fadeOutFrames}
            onChange={(e) => onFadeOutChange(Number(e.target.value))}
            className="flex-1 accent-[#8B5CF6] cursor-pointer"
          />
          <span className="font-mono tabular-nums text-white w-11 text-right">
            {fadeOutFrames}f
          </span>
        </div>
      </div>

      {/* Track Library List */}
      <div className="border-t border-[#242424] pt-4">
        <h3 className="text-xs font-medium text-[#E4E4E7] mb-2.5">
          Local Library ({tracks.length})
        </h3>
        {tracks.length === 0 ? (
          <p className="text-xs text-[#71717A]">
            No audio files in public/audio. Upload a track or run synth:audio.
          </p>
        ) : (
          <div className="flex flex-col divide-y divide-[#202020]">
            {tracks.map((track) => {
              const isSelected = selectedAudioSrc === track.relativePath;
              return (
                <div
                  key={track.relativePath}
                  className="py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => onSelectTrack(track.relativePath)}
                    className={`min-w-0 flex-1 text-left truncate cursor-pointer ${
                      isSelected ? 'text-[#C4B5FD] font-medium' : 'text-[#A1A1AA] hover:text-white'
                    }`}
                  >
                    {track.name}
                  </button>
                  <span className="font-mono tabular-nums text-[11px] text-[#71717A] shrink-0">
                    {formatBytes(track.sizeBytes)}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDelete(track.name, track.relativePath)}
                    aria-label={`Delete ${track.name}`}
                    className="p-1 text-[#71717A] hover:text-red-400 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {statusMessage && <p className="text-xs text-[#A1A1AA]">{statusMessage}</p>}
    </div>
  );
};
