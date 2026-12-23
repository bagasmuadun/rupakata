import { Copy, FolderOpen, Plus, Trash2, X } from 'lucide-react';
import type { ProjectSummary } from '../types.ts';

interface ProjectsModalProps {
  open: boolean;
  onClose: () => void;
  projects: ProjectSummary[];
  activeProjectId: string;
  onOpenProject: (id: string) => void;
  onNewProject: () => void;
  onDuplicateCurrent: () => void;
  onDeleteProject: (id: string) => void;
}

export function ProjectsModal({
  open,
  onClose,
  projects,
  activeProjectId,
  onOpenProject,
  onNewProject,
  onDuplicateCurrent,
  onDeleteProject,
}: ProjectsModalProps) {
  if (!open) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-[#10131e] border border-[#272e47] shadow-[0_24px_80px_rgba(0,0,0,0.75)] overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#1f253a]">
          <div className="flex items-center gap-2">
            <FolderOpen className="w-4 h-4 text-[#7f96ff]" />
            <h2 className="text-[14px] font-semibold text-white">Manajer Proyek</h2>
          </div>
          <button onClick={onClose} className="text-[#8a94b2] hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 max-h-[65vh] overflow-y-auto">
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => {
                onNewProject();
                onClose();
              }}
              className="h-9 rounded-lg bg-[#5e7bff] hover:bg-[#718aff] text-white text-[11.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Proyek Baru
            </button>
            <button
              onClick={() => {
                onDuplicateCurrent();
                onClose();
              }}
              className="h-9 rounded-lg bg-[#171c2e] hover:bg-[#212842] border border-[#2b3452] text-[#dce5f9] text-[11.5px] font-medium flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" /> Duplikat Aktif
            </button>
          </div>

          {projects.length === 0 ? (
            <p className="text-[11.5px] text-[#7f89a8] text-center py-6">
              Belum ada proyek tersimpan. Tekan <strong>⌘S</strong> untuk menyimpan proyek pertamamu.
            </p>
          ) : (
            <div className="space-y-1.5">
              {projects.map((p) => {
                const isActive = p.id === activeProjectId;
                return (
                  <div
                    key={p.id}
                    className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 transition ${
                      isActive
                        ? 'bg-[#1a223b] border-[#5e7bff]'
                        : 'bg-[#141827] border-[#242a40] hover:border-[#394366]'
                    }`}
                  >
                    <button
                      onClick={() => {
                        onOpenProject(p.id);
                        onClose();
                      }}
                      className="text-left flex-1 min-w-0 cursor-pointer"
                    >
                      <div className="text-[12px] font-semibold text-white truncate">
                        {p.title}
                      </div>
                      <div className="text-[9.5px] font-mono text-[#7c87a6] mt-0.5">
                        {p.clipsCount ?? 0} klip · {p.captionsCount ?? 0} teks · {p.overlaysCount ?? 0} overlay
                      </div>
                    </button>
                    <button
                      onClick={() => onDeleteProject(p.id)}
                      title="Hapus proyek"
                      className="p-1.5 rounded-md hover:bg-rose-500/20 text-[#7e88a6] hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
