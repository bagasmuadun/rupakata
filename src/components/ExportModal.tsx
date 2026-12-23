import { CheckCircle2, Download, Film, Loader2, X } from 'lucide-react';
import { useState } from 'react';
import { type ExportProgressUpdate, exportProjectToMp4 } from '../lib/exporterClient.ts';
import { getTotalTimelineDuration } from '../lib/timeMapping.ts';
import type { RupaKataProject } from '../types.ts';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  project: RupaKataProject;
}

export function ExportModal({ open, onClose, project }: ExportModalProps) {
  const [resolution, setResolution] = useState<'1080x1920' | '720x1280'>('1080x1920');
  const [fps, setFps] = useState<30 | 60>(30);
  const [quality, setQuality] = useState<'draft' | 'standard' | 'high'>('standard');
  const [includeCaptions, setIncludeCaptions] = useState(true);
  const [includeOverlays, setIncludeOverlays] = useState(true);
  const [includeSfx, setIncludeSfx] = useState(true);
  const [includeBgm, setIncludeBgm] = useState(true);
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState<ExportProgressUpdate | null>(null);

  if (!open) return null;

  const totalDur = getTotalTimelineDuration(project.clips);

  const handleExport = async () => {
    setRunning(true);
    setStatus({ phase: 'frames', progress: 2, message: 'Memulai export...' });
    try {
      const [width, height] = resolution.split('x').map(Number);
      const res = await exportProjectToMp4(
        project,
        { width, height, fps, quality, includeCaptions, includeOverlays, includeSfx, includeBgm },
        (u) => setStatus(u)
      );
      setStatus(res);
    } catch (err) {
      setStatus({
        phase: 'error',
        progress: 0,
        message: 'Export gagal',
        error: (err as Error).message,
      });
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-[#10131e] border border-[#272e47] shadow-[0_24px_80px_rgba(0,0,0,0.75)] overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#1f253a]">
          <div className="flex items-center gap-2">
            <Film className="w-4 h-4 text-[#7f96ff]" />
            <h2 className="text-[14px] font-semibold text-white">Ekspor Video 9:16 MP4</h2>
          </div>
          <button
            onClick={onClose}
            disabled={running}
            className="text-[#8a94b2] hover:text-white disabled:opacity-30 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#161a29] border border-[#232940] text-[12px]">
            <span className="text-[#98a3c2] truncate max-w-[220px]">{project.title}</span>
            <span className="font-mono text-[#e2e8f6]">{totalDur.toFixed(1)}s · {project.clips.length} klip</span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1.5">
              <span className="text-[11px] font-medium text-[#98a3c2]">Resolusi</span>
              <select
                value={resolution}
                onChange={(e) => setResolution(e.target.value as '1080x1920' | '720x1280')}
                disabled={running}
                className="w-full h-9 px-2.5 rounded-lg bg-[#161a29] border border-[#272e47] text-[12px] text-white outline-none"
              >
                <option value="1080x1920">1080 × 1920 (Full HD)</option>
                <option value="720x1280">720 × 1280 (Cepat)</option>
              </select>
            </label>
            <label className="space-y-1.5">
              <span className="text-[11px] font-medium text-[#98a3c2]">FPS</span>
              <select
                value={fps}
                onChange={(e) => setFps(Number(e.target.value) as 30 | 60)}
                disabled={running}
                className="w-full h-9 px-2.5 rounded-lg bg-[#161a29] border border-[#272e47] text-[12px] text-white outline-none"
              >
                <option value={30}>30 fps</option>
                <option value={60}>60 fps</option>
              </select>
            </label>
          </div>

          <div className="space-y-1.5">
            <span className="text-[11px] font-medium text-[#98a3c2]">Kualitas Bitrate</span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'draft', label: 'Draft', sub: '4 Mbps' },
                  { id: 'standard', label: 'Standar', sub: '8 Mbps' },
                  { id: 'high', label: 'Tinggi', sub: '12 Mbps' },
                ] as const
              ).map((q) => (
                <button
                  key={q.id}
                  disabled={running}
                  onClick={() => setQuality(q.id)}
                  className={`py-2 rounded-lg border text-center transition cursor-pointer ${
                    quality === q.id
                      ? 'bg-[#5e7bff]/20 border-[#5e7bff] text-white'
                      : 'bg-[#161a29] border-[#242a40] text-[#98a3c2] hover:text-white'
                  }`}
                >
                  <div className="text-[11.5px] font-semibold">{q.label}</div>
                  <div className="text-[9.5px] opacity-75">{q.sub}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-4 pt-1">
            <label className="flex items-center gap-2 text-[11.5px] text-[#cbd4eb] cursor-pointer">
              <input
                type="checkbox"
                checked={includeCaptions}
                onChange={(e) => setIncludeCaptions(e.target.checked)}
                disabled={running}
                className="accent-[#5e7bff]"
              />
              Caption ({project.captions.length})
            </label>
            <label className="flex items-center gap-2 text-[11.5px] text-[#cbd4eb] cursor-pointer">
              <input
                type="checkbox"
                checked={includeOverlays}
                onChange={(e) => setIncludeOverlays(e.target.checked)}
                disabled={running}
                className="accent-[#f472b6]"
              />
              Overlay ({project.overlays?.length || 0})
            </label>
            <label className="flex items-center gap-2 text-[11.5px] text-[#cbd4eb] cursor-pointer">
              <input
                type="checkbox"
                checked={includeSfx}
                onChange={(e) => setIncludeSfx(e.target.checked)}
                disabled={running}
                className="accent-[#34d399]"
              />
              SFX Teks ({project.sfxEvents.length})
            </label>
            <label className="flex items-center gap-2 text-[11.5px] text-[#cbd4eb] cursor-pointer">
              <input
                type="checkbox"
                checked={includeBgm}
                onChange={(e) => setIncludeBgm(e.target.checked)}
                disabled={running}
                className="accent-[#f59e0b]"
              />
              Suara 1 ({project.audioClips.length})
            </label>
          </div>

          {/* Progress or Result */}
          {status && (
            <div className="rounded-xl bg-[#0b0e17] border border-[#232940] p-3.5 space-y-2">
              {status.phase === 'done' ? (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 text-emerald-400 text-[12.5px] font-semibold">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{status.message}</span>
                  </div>
                  <div className="text-[11px] text-[#95a0be]">
                    Ukuran: {status.fileSize ? `${(status.fileSize / 1024 / 1024).toFixed(2)} MB` : '-'} · Durasi: {status.duration}s
                  </div>
                  {status.outputUrl && (
                    <a
                      href={status.outputUrl}
                      download
                      className="h-9 w-full rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#07110d] font-semibold text-[12px] flex items-center justify-center gap-1.5 transition"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Unduh MP4
                    </a>
                  )}
                </div>
              ) : status.phase === 'error' ? (
                <div className="text-rose-400 text-[11.5px]">
                  <div className="font-semibold mb-1">Gagal mengekspor</div>
                  <div className="opacity-85 break-words">{status.error}</div>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11.5px]">
                    <span className="flex items-center gap-2 text-[#d6dff5]">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#7f96ff]" />
                      {status.message}
                    </span>
                    <span className="font-mono text-[#7f96ff]">{status.progress}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-[#1a2034] overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#5e7bff] to-[#9b6bff] transition-all duration-300"
                      style={{ width: `${status.progress}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              onClick={onClose}
              disabled={running}
              className="h-9 px-4 rounded-lg bg-[#1a1f32] hover:bg-[#232a42] text-[#cbd4eb] text-[12px] font-medium cursor-pointer"
            >
              Tutup
            </button>
            <button
              onClick={handleExport}
              disabled={running}
              className="h-9 px-5 rounded-lg bg-[#6b86ff] hover:bg-[#7d95ff] disabled:opacity-50 text-white text-[12px] font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              {running ? 'Merender...' : 'Mulai Ekspor'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
