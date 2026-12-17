import React, {useRef, useState} from 'react';
import {Check, Copy, FolderOpen, Trash2, Upload} from 'lucide-react';
import type {AssetItem} from '../types';
import {formatBytes} from '../utils/format';

interface AssetManagerPanelProps {
  assets: AssetItem[];
  onRefreshAssets: () => Promise<void>;
}

export const AssetManagerPanel: React.FC<AssetManagerPanelProps> = ({
  assets,
  onRefreshAssets,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > 25 * 1024 * 1024) {
      setStatusMessage('Asset exceeds 25 MB limit.');
      return;
    }

    setUploading(true);
    setStatusMessage(`Uploading ${file.name}...`);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const result = typeof reader.result === 'string' ? reader.result : '';
        const res = await fetch('/api/assets/upload', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({filename: file.name, dataBase64: result}),
        });
        if (res.ok) {
          setStatusMessage(`Saved to public/assets/${file.name}`);
          await onRefreshAssets();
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

  const handleDelete = async (name: string) => {
    try {
      const res = await fetch(`/api/assets/${encodeURIComponent(name)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setStatusMessage(`Removed ${name}`);
        await onRefreshAssets();
      }
    } catch {
      setStatusMessage('Failed to delete asset');
    }
  };

  const copyStaticFileSnippet = async (relativePath: string) => {
    const snippet = `staticFile('${relativePath}')`;
    try {
      await navigator.clipboard.writeText(snippet);
      setCopiedPath(relativePath);
      window.setTimeout(() => setCopiedPath(null), 1600);
    } catch {
      setStatusMessage(snippet);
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
            Project Assets
          </h2>
          <p className="text-xs text-[#A1A1AA] mt-0.5">
            Local images, 3D models, fonts, and clips under public/assets.
          </p>
        </div>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#181818] hover:bg-[#222222] border border-[#262626] text-xs font-medium text-white transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Upload className="w-3.5 h-3.5" />
          <span>Upload Asset</span>
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept=".png,.jpg,.jpeg,.webp,.svg,.woff2,.ttf,.otf,.glb,.gltf,.mp4,.webm"
          onChange={handleUpload}
          className="hidden"
        />
      </div>

      {assets.length === 0 ? (
        <div className="py-8 px-4 rounded-md bg-[#161616] border border-[#242424] flex flex-col items-center text-center gap-2">
          <FolderOpen className="w-6 h-6 text-[#71717A]" />
          <p className="text-xs font-medium text-[#E4E4E7]">No external assets uploaded</p>
          <p className="text-[11px] text-[#71717A] max-w-xs">
            Upload images, SVGs, GLB models, or fonts here to reference them reliably in generated
            Remotion scenes via staticFile().
          </p>
        </div>
      ) : (
        <div className="flex flex-col divide-y divide-[#202020]">
          {assets.map((asset) => {
            const copied = copiedPath === asset.relativePath;
            return (
              <div
                key={asset.relativePath}
                className="py-2.5 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-white truncate font-medium">{asset.name}</div>
                  <div className="text-[11px] font-mono text-[#71717A] mt-0.5">
                    {asset.kind} · {formatBytes(asset.sizeBytes)}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => copyStaticFileSnippet(asset.relativePath)}
                    title="Copy staticFile() path"
                    className="p-1.5 rounded bg-[#181818] hover:bg-[#242424] text-[#A1A1AA] hover:text-white transition-colors cursor-pointer"
                  >
                    {copied ? (
                      <Check className="w-3.5 h-3.5 text-[#8B5CF6]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(asset.name)}
                    aria-label={`Delete ${asset.name}`}
                    className="p-1.5 rounded hover:bg-[#1E1E1E] text-[#71717A] hover:text-red-400 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {statusMessage && <p className="text-xs text-[#A1A1AA]">{statusMessage}</p>}
    </div>
  );
};
