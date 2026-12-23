import {
  Download,
  FolderOpen,
  Keyboard,
  LayoutTemplate,
  Palette,
  Redo2,
  Save,
  Smartphone,
  Sparkles,
  Undo2,
  Upload,
} from 'lucide-react';
import { useState } from 'react';

interface TopBarProps {
  projectTitle: string;
  onTitleChange: (title: string) => void;
  onUploadClick: () => void;
  onSaveProject: () => void;
  onOpenProjects: () => void;
  onOpenBrandKits: () => void;
  savedToast: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  showSafeZone: boolean;
  onToggleSafeZone: () => void;
  onOpenShortcuts: () => void;
  onOpenExport: () => void;
  hasVideo: boolean;
  whisperModel: string | null;
  isDemoMode?: boolean;
  onOpenDemoInfo?: () => void;
}

export function TopBar({
  projectTitle,
  onTitleChange,
  onUploadClick,
  onSaveProject,
  onOpenProjects,
  onOpenBrandKits,
  savedToast,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  showSafeZone,
  onToggleSafeZone,
  onOpenShortcuts,
  onOpenExport,
  hasVideo,
  whisperModel,
  isDemoMode,
  onOpenDemoInfo,
}: TopBarProps) {
  const [editingTitle, setEditingTitle] = useState(false);

  return (
    <header className="h-12 shrink-0 flex items-center justify-between px-2.5 sm:px-3 bg-[#0c0f17] border-b border-[#1f2438] select-none z-20 gap-2">
      {/* Left: Brand RupaKata + bagasstudio.lab */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 shrink-0">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#6d87ff] via-[#5e7bff] to-[#9b6bff] flex items-center justify-center shadow-[0_2px_12px_rgba(94,123,255,0.38)] shrink-0">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
              <path
                d="M5 6.5C5 5.67 5.67 5 6.5 5H13.5C16.54 5 19 7.46 19 10.5C19 13.54 16.54 16 13.5 16H9.5V19H5V6.5Z"
                fill="white"
                fillOpacity="0.95"
              />
              <circle cx="13" cy="10.5" r="2.2" fill="#5e7bff" />
            </svg>
          </div>
          <div className="flex flex-col leading-none">
            <div className="flex items-baseline gap-1.5">
              <span className="text-[13.5px] sm:text-[14px] font-bold tracking-tight text-white">RupaKata</span>
              <span className="hidden sm:inline text-[9.5px] font-medium tracking-wide text-[#7c88ab]">
                bagasstudio.lab
              </span>
            </div>
            <span className="sm:hidden text-[8.5px] font-medium tracking-wide text-[#7c88ab] mt-0.5">
              bagasstudio.lab
            </span>
          </div>
        </div>

        <div className="hidden sm:block w-px h-5 bg-[#23283d] mx-1" />

        <button
          onClick={onUploadClick}
          title="Import Video Talking Head"
          className="h-7 px-2 sm:px-2.5 rounded-md bg-[#161a29] hover:bg-[#1e2438] border border-[#272d44] text-[#cfd8ee] text-[11px] font-medium flex items-center gap-1.5 transition cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5 text-[#7f96ff]" />
          <span className="hidden sm:inline">Import</span>
        </button>

        <button
          onClick={onOpenProjects}
          title="Manajer Proyek"
          className="hidden md:flex h-7 px-2 rounded-md bg-[#161a29] hover:bg-[#1e2438] border border-[#272d44] text-[#cfd8ee] text-[11px] font-medium items-center gap-1 transition cursor-pointer"
        >
          <FolderOpen className="w-3.5 h-3.5 text-[#8ea4ff]" />
          <span className="hidden lg:inline">Proyek</span>
        </button>

        <button
          onClick={onOpenBrandKits}
          title="Brand Kit & Resep Gaya"
          className="h-7 px-2 rounded-md bg-[#1a1822] hover:bg-[#252130] border border-amber-400/30 text-amber-200 text-[11px] font-medium flex items-center gap-1 transition cursor-pointer"
        >
          <Palette className="w-3.5 h-3.5 text-amber-400" />
          <span className="hidden lg:inline">Resep</span>
        </button>

        <button
          onClick={onSaveProject}
          title="Simpan Proyek (⌘S)"
          className="hidden md:flex h-7 w-7 rounded-md bg-transparent hover:bg-[#191e30] text-[#8d98b6] hover:text-white items-center justify-center transition cursor-pointer"
        >
          <Save className="w-3.5 h-3.5" />
        </button>

        {savedToast && (
          <span className="text-[10.5px] text-emerald-400 font-medium bg-emerald-500/10 border border-emerald-500/25 px-2 py-0.5 rounded-full">
            Tersimpan
          </span>
        )}
      </div>

      {/* Center: Project title (desktop/tablet) */}
      <div className="hidden md:flex flex-1 items-center justify-center px-3 min-w-0">
        {editingTitle ? (
          <input
            autoFocus
            value={projectTitle}
            onChange={(e) => onTitleChange(e.target.value)}
            onBlur={() => setEditingTitle(false)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === 'Escape') setEditingTitle(false);
            }}
            className="bg-[#161a29] border border-[#5e7bff] text-white text-[12.5px] font-semibold text-center rounded-md px-3 py-1 outline-none w-64 max-w-full"
          />
        ) : (
          <button
            onClick={() => setEditingTitle(true)}
            title="Klik untuk ganti judul proyek"
            className="text-[12.5px] font-semibold text-[#e6ecf8] hover:text-white hover:bg-[#161a29] px-3 py-1 rounded-md truncate max-w-[300px] transition cursor-pointer"
          >
            {projectTitle || 'Proyek Talking Head Baru'}
          </button>
        )}
      </div>

      {/* Right: Tools & Ekspor */}
      <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
        {isDemoMode ? (
          <button
            onClick={onOpenDemoInfo}
            title="Mode Demo Web — Klik untuk download versi penuh gratis"
            className="flex items-center gap-1 px-2 sm:px-2.5 py-0.5 rounded-full bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-[9.5px] sm:text-[10px] font-semibold text-amber-200 transition cursor-pointer"
          >
            <Sparkles className="w-2.5 h-2.5 text-amber-400 shrink-0" />
            <span className="sm:hidden">Demo</span>
            <span className="hidden sm:inline">Demo · Download</span>
          </button>
        ) : whisperModel ? (
          <div
            title={`Whisper Lokal aktif: ${whisperModel}`}
            className="hidden lg:flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-[10px] font-medium text-emerald-300 mr-1"
          >
            <Sparkles className="w-2.5 h-2.5" />
            <span>ID–EN Lokal</span>
          </div>
        ) : null}

        <button
          onClick={onUndo}
          disabled={!canUndo}
          title="Undo (⌘Z)"
          className="hidden sm:flex h-7 w-7 rounded-md hover:bg-[#191e30] disabled:opacity-30 text-[#9aa4c2] hover:text-white items-center justify-center transition cursor-pointer disabled:cursor-not-allowed"
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={onRedo}
          disabled={!canRedo}
          title="Redo (⌘⇧Z)"
          className="hidden sm:flex h-7 w-7 rounded-md hover:bg-[#191e30] disabled:opacity-30 text-[#9aa4c2] hover:text-white items-center justify-center transition cursor-pointer disabled:cursor-not-allowed"
        >
          <Redo2 className="w-3.5 h-3.5" />
        </button>

        <div className="hidden md:block w-px h-4 bg-[#23283d] mx-1" />

        <button
          onClick={onToggleSafeZone}
          title="Toggle Safe Zone TikTok / Reels"
          className={`hidden sm:flex h-7 w-7 rounded-md items-center justify-center transition cursor-pointer ${
            showSafeZone
              ? 'bg-[#5e7bff]/20 text-[#9cb0ff] border border-[#5e7bff]/40'
              : 'hover:bg-[#191e30] text-[#8d98b6] hover:text-white'
          }`}
        >
          <Smartphone className="w-3.5 h-3.5" />
        </button>

        <button
          onClick={onOpenShortcuts}
          title="Shortcut Keyboard"
          className="hidden lg:flex h-7 w-7 rounded-md hover:bg-[#191e30] text-[#8d98b6] hover:text-white items-center justify-center transition cursor-pointer"
        >
          <Keyboard className="w-3.5 h-3.5" />
        </button>

        <div className="hidden md:flex items-center gap-1 px-2 py-1 rounded-md bg-[#141826] border border-[#23283d] text-[10px] font-medium text-[#8a94b2]">
          <LayoutTemplate className="w-3 h-3 text-[#7f96ff]" />
          <span>9:16</span>
        </div>

        <button
          onClick={onOpenExport}
          disabled={!hasVideo}
          className="h-7 sm:h-8 px-2.5 sm:px-3.5 rounded-lg bg-[#6b86ff] hover:bg-[#7d95ff] disabled:opacity-40 text-white text-[11px] sm:text-[12px] font-semibold flex items-center gap-1 sm:gap-1.5 shadow-[0_2px_14px_rgba(94,123,255,0.35)] transition cursor-pointer disabled:cursor-not-allowed"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Ekspor</span>
        </button>
      </div>
    </header>
  );
}
