import { Check, Palette, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import type { BrandKit } from '../types.ts';

interface BrandKitModalProps {
  open: boolean;
  onClose: () => void;
  kits: BrandKit[];
  activeKitId?: string;
  onApplyKit: (kit: BrandKit) => void;
  onSaveCurrentAsKit: (name: string, clientTag: string) => void;
  onDeleteKit: (id: string) => void;
}

export function BrandKitModal({
  open,
  onClose,
  kits,
  activeKitId,
  onApplyKit,
  onSaveCurrentAsKit,
  onDeleteKit,
}: BrandKitModalProps) {
  const [name, setName] = useState('');
  const [clientTag, setClientTag] = useState('');
  const [showForm, setShowForm] = useState(false);

  if (!open) return null;

  const handleSave = () => {
    const clean = name.trim();
    if (!clean) return;
    onSaveCurrentAsKit(clean, clientTag.trim() || 'Klien UGC');
    setName('');
    setClientTag('');
    setShowForm(false);
  };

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
            <Palette className="w-4 h-4 text-amber-400" />
            <div>
              <h2 className="text-[14px] font-semibold text-white leading-tight">
                Brand Kit &amp; Resep Gaya
              </h2>
              <p className="text-[10.5px] text-[#8a95b5]">
                1-klik terapkan caption, warna, kurva, SFX, &amp; kamera untuk tiap klien
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-[#8a94b2] hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 max-h-[68vh] overflow-y-auto">
          {!showForm ? (
            <button
              onClick={() => setShowForm(true)}
              className="w-full h-9 rounded-xl bg-[#171c2e] hover:bg-[#1f2640] border border-dashed border-[#465585] text-[12px] font-semibold text-[#e2e9fc] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-amber-300" />
              Simpan Pengaturan Saat Ini sebagai Resep Baru
            </button>
          ) : (
            <div className="rounded-xl bg-[#151a2a] border border-amber-400/35 p-3 space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <input
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nama resep (mis. Klien Kopi)"
                  className="h-8 px-2.5 rounded-lg bg-[#0b0e17] border border-[#2a314a] text-[11.5px] text-white outline-none focus:border-amber-400"
                />
                <input
                  value={clientTag}
                  onChange={(e) => setClientTag(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSave()}
                  placeholder="Label klien (opsional)"
                  className="h-8 px-2.5 rounded-lg bg-[#0b0e17] border border-[#2a314a] text-[11.5px] text-white outline-none focus:border-amber-400"
                />
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  onClick={() => setShowForm(false)}
                  className="h-7 px-3 rounded-md text-[11px] text-[#9aa5c4] hover:text-white cursor-pointer"
                >
                  Batal
                </button>
                <button
                  onClick={handleSave}
                  disabled={!name.trim()}
                  className="h-7 px-3.5 rounded-md bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-[#0c0f16] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Check className="w-3 h-3" /> Simpan Resep
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-2">
            {kits.map((kit) => {
              const isActive = activeKitId === kit.id;
              return (
                <div
                  key={kit.id}
                  onClick={() => {
                    onApplyKit(kit);
                    onClose();
                  }}
                  className={`group rounded-xl p-3 border transition cursor-pointer flex items-center justify-between gap-3 ${
                    isActive
                      ? 'bg-[#1a223b] border-[#5e7bff]'
                      : 'bg-[#141827] border-[#252c44] hover:border-[#3d4870] hover:bg-[#191f32]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-9 h-9 rounded-lg shrink-0 flex items-center justify-center border border-white/15"
                      style={{ backgroundColor: `${kit.accentColor}28` }}
                    >
                      <Sparkles className="w-4 h-4" style={{ color: kit.accentColor }} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[12.5px] font-semibold text-white truncate">
                          {kit.name}
                        </span>
                        <span className="text-[9.5px] px-1.5 py-0.5 rounded bg-[#0c0f18] border border-[#283049] text-[#a6b2d4] shrink-0">
                          {kit.clientTag}
                        </span>
                      </div>
                      <div className="text-[10px] text-[#848fad] mt-0.5 truncate">
                        Caption: {kit.captionStyle.name} · SFX: {kit.autoSfx.sfxMode === 'manual' ? 'Manual' : kit.autoSfx.cueSfxId} · Easing: {kit.cameraDefaultEasing}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[10.5px] font-semibold px-2.5 py-1 rounded-md bg-[#5e7bff]/20 text-[#9db1ff] group-hover:bg-[#5e7bff] group-hover:text-white transition">
                      Pakai
                    </span>
                    {!kit.isBuiltin && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteKit(kit.id);
                        }}
                        title="Hapus Brand Kit"
                        className="p-1.5 rounded-md hover:bg-rose-500/20 text-[#7e88a6] hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
