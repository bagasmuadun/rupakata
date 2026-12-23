import { Sparkles, Wand2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { AutoDirectorSuggestion } from '../lib/autoDirector.ts';
import type { CameraKeyframe } from '../types.ts';

interface AutoDirectorModalProps {
  open: boolean;
  onClose: () => void;
  suggestions: AutoDirectorSuggestion[];
  suggestedKeyframes: CameraKeyframe[];
  onApply: (selectedOverlays: AutoDirectorSuggestion[], includeCameraKeyframes: boolean) => void;
}

export function AutoDirectorModal({
  open,
  onClose,
  suggestions: initialSuggestions,
  suggestedKeyframes,
  onApply,
}: AutoDirectorModalProps) {
  const [items, setItems] = useState<AutoDirectorSuggestion[]>(initialSuggestions);
  const [includeCam, setIncludeCam] = useState(false); // respect user's manual-camera preference!

  useEffect(() => {
    if (open) {
      setItems(initialSuggestions);
      setIncludeCam(false);
    }
  }, [open, initialSuggestions]);

  if (!open) return null;

  const selectedCount = items.filter((i) => i.selected).length;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl bg-[#10131e] border border-[#272e47] shadow-[0_24px_80px_rgba(0,0,0,0.75)] overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#1f253a]">
          <div className="flex items-center gap-2">
            <Wand2 className="w-4 h-4 text-fuchsia-400" />
            <div>
              <h2 className="text-[14px] font-semibold text-white leading-tight">
                Auto-Director UGC
              </h2>
              <p className="text-[10.5px] text-[#8a95b5]">
                Rekomendasi motion graphic otomatis dari transkrip ucapan (offline, gratis)
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-[#8a94b2] hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 max-h-[60vh] overflow-y-auto">
          {items.length === 0 ? (
            <div className="py-8 text-center text-[12px] text-[#8590b0]">
              Tidak ada pola ucapan terdeteksi. Pastikan <strong>Auto Caption</strong> sudah dibuat dulu.
            </div>
          ) : (
            <div className="space-y-2">
              {items.map((it) => (
                <label
                  key={it.id}
                  className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition ${
                    it.selected
                      ? 'bg-[#1a152b] border-fuchsia-400/50'
                      : 'bg-[#121623] border-[#22283d] opacity-65'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={it.selected}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((x) => (x.id === it.id ? { ...x, selected: e.target.checked } : x))
                      )
                    }
                    className="mt-1 accent-fuchsia-400"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11.5px] font-semibold text-white truncate">
                        {it.overlay.title}
                      </span>
                      <span className="text-[9.5px] font-mono text-fuchsia-300 shrink-0">
                        OV{it.overlay.track} · {it.overlay.start.toFixed(1)}s
                      </span>
                    </div>
                    <div className="text-[10px] text-[#98a3c2] mt-0.5">{it.reason}</div>
                  </div>
                </label>
              ))}
            </div>
          )}

          {suggestedKeyframes.length > 0 && (
            <label className="flex items-center gap-2 p-2.5 rounded-lg bg-[#0e1526] border border-sky-500/25 text-[11px] text-sky-200 cursor-pointer">
              <input
                type="checkbox"
                checked={includeCam}
                onChange={(e) => setIncludeCam(e.target.checked)}
                className="accent-sky-400"
              />
              <span>
                Sekalian tambahkan <strong>{suggestedKeyframes.length} keyframe kamera ◆</strong> (zoom punch saat angka muncul)
              </span>
            </label>
          )}
        </div>

        <div className="px-4 py-3 border-t border-[#1f253a] flex items-center justify-between">
          <span className="text-[11px] text-[#8a94b2]">
            {selectedCount} overlay dipilih
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="h-8 px-3.5 rounded-lg bg-[#1a1f32] text-[#cbd4eb] text-[11.5px] font-medium cursor-pointer"
            >
              Batal
            </button>
            <button
              disabled={selectedCount === 0 && !includeCam}
              onClick={() => {
                onApply(
                  items.filter((i) => i.selected),
                  includeCam
                );
                onClose();
              }}
              className="h-8 px-4 rounded-lg bg-fuchsia-500 hover:bg-fuchsia-400 disabled:opacity-40 text-white text-[11.5px] font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Terapkan ke Timeline
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
