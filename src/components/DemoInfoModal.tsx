import { Check, Copy, Download, ExternalLink, Laptop, Sparkles, X } from 'lucide-react';
import { useState } from 'react';
import { GITHUB_URL } from '../lib/demoData.ts';

interface DemoInfoModalProps {
  open: boolean;
  onClose: () => void;
  reason?: 'export' | 'whisper' | 'clipper' | 'info';
  onTryOwnVideo?: () => void;
}

const REASON_COPY: Record<string, { title: string; desc: string }> = {
  export: {
    title: 'Export MP4 1080×1920 Berjalan Lokal',
    desc: 'Di Mode Demo Web, semua fitur editing, preview, template caption, motion graphic UGC, & kamera bisa kamu coba langsung di browser. Untuk render & unduh MP4 tanpa watermark/batas, jalankan RupaKata gratis di komputer kamu.',
  },
  whisper: {
    title: 'Auto Caption Whisper ID–EN Lokal',
    desc: 'Auto Caption memakai model Whisper lokal (ggml-large-v3-turbo.bin) yang berjalan 100% offline & gratis di komputer kamu. Di Demo Web ini sudah tersedia contoh transkrip ID–EN siap coba (termasuk fitur Fix Typo & Buang Filler)!',
  },
  clipper: {
    title: 'Auto Clipper FFmpeg Lokal',
    desc: 'Deteksi jeda hening otomatis membutuhkan FFmpeg lokal. Di Demo Web, kamu tetap bisa mencoba potong manual (Split S), Edit Video Lewat Teks (✂️), dan tombol Buang Filler pada video demo!',
  },
  info: {
    title: 'RupaKata — Mode Demo Web',
    desc: 'Aplikasi editor video Talking Head & UGC open-source oleh bagasstudio.lab. Semua yang kamu coba di browser ini gratis & aman (video pribadimu tidak pernah di-upload ke server mana pun).',
  },
};

const INSTALL_CMD = `git clone ${GITHUB_URL}.git && cd rupakata && npm install && npm run build && npm run start`;

export function DemoInfoModal({ open, onClose, reason = 'info', onTryOwnVideo }: DemoInfoModalProps) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;
  const copy = REASON_COPY[reason] || REASON_COPY.info;

  const handleCopy = () => {
    navigator.clipboard?.writeText(INSTALL_CMD).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-[#10131e] border border-[#2c3554] shadow-[0_24px_80px_rgba(0,0,0,0.8)] overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#1f253a] bg-gradient-to-r from-[#171c32] to-[#111524]">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-400" />
            <h2 className="text-[14px] font-semibold text-white">{copy.title}</h2>
          </div>
          <button onClick={onClose} className="text-[#8a94b2] hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-[12px] text-[#c2cde8] leading-relaxed">{copy.desc}</p>

          <div className="rounded-xl bg-[#090c13] border border-[#232a42] p-3 space-y-2">
            <div className="flex items-center justify-between text-[10.5px] text-[#8a96b5]">
              <span className="flex items-center gap-1.5 font-medium">
                <Laptop className="w-3.5 h-3.5 text-[#7f96ff]" /> Jalankan Gratis di Mac / PC (Rp 0/bulan)
              </span>
              <button
                onClick={handleCopy}
                className="flex items-center gap-1 text-[#8ea4ff] hover:text-white cursor-pointer"
              >
                {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                {copied ? 'Tersalin' : 'Salin'}
              </button>
            </div>
            <code className="block text-[10px] font-mono text-emerald-300 bg-[#0d121d] p-2 rounded-lg overflow-x-auto whitespace-nowrap">
              {INSTALL_CMD}
            </code>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noreferrer"
              className="flex-1 h-9 rounded-lg bg-[#6b86ff] hover:bg-[#7d95ff] text-white text-[12px] font-semibold flex items-center justify-center gap-1.5 transition"
            >
              <Download className="w-3.5 h-3.5" />
              GitHub &amp; Download
              <ExternalLink className="w-3 h-3 opacity-80" />
            </a>
            {onTryOwnVideo && (
              <button
                onClick={() => {
                  onClose();
                  onTryOwnVideo();
                }}
                className="h-9 px-3.5 rounded-lg bg-[#1a2034] hover:bg-[#232b45] border border-[#2d3654] text-[#dce5f9] text-[11.5px] font-medium cursor-pointer"
              >
                Tes Video Sendiri
              </button>
            )}
          </div>

          <p className="text-[10px] text-[#707a99] text-center">
            Open-source MIT · Dibuat oleh <strong>bagasstudio.lab</strong>
          </p>
        </div>
      </div>
    </div>
  );
}
