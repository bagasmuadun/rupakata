import { Keyboard, X } from 'lucide-react';

const SHORTCUTS = [
  { keys: ['Space'], desc: 'Play / Pause preview' },
  { keys: ['S'], desc: 'Split (potong) klip di posisi playhead' },
  { keys: ['Delete', 'Backspace'], desc: 'Hapus klip / SFX / caption terpilih' },
  { keys: ['←', '→'], desc: 'Geser playhead 0.1 detik (Shift: 1 detik)' },
  { keys: ['⌘', 'Z'], desc: 'Undo perubahan terakhir' },
  { keys: ['⌘', '⇧', 'Z'], desc: 'Redo perubahan' },
  { keys: ['⌘', 'S'], desc: 'Simpan proyek lokal' },
];

export function ShortcutsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;
  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl bg-[#10131e] border border-[#272e47] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#1f253a]">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-white">
            <Keyboard className="w-4 h-4 text-[#7f96ff]" />
            <span>Shortcut Keyboard</span>
          </div>
          <button onClick={onClose} className="text-[#8a94b2] hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 space-y-2.5">
          {SHORTCUTS.map((item) => (
            <div key={item.desc} className="flex items-center justify-between text-[12px]">
              <span className="text-[#b6c1dc]">{item.desc}</span>
              <div className="flex items-center gap-1">
                {item.keys.map((k) => (
                  <kbd
                    key={k}
                    className="px-1.5 py-0.5 rounded bg-[#181d2f] border border-[#2c3450] font-mono text-[10px] text-white"
                  >
                    {k}
                  </kbd>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
