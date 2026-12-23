import {
  Film,
  Layers,
  Palette,
  Sliders,
  Type,
  Volume2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { AutoDirectorModal } from './components/AutoDirectorModal.tsx';
import { BrandKitModal } from './components/BrandKitModal.tsx';
import { DemoInfoModal } from './components/DemoInfoModal.tsx';
import { ExportModal } from './components/ExportModal.tsx';
import { InspectorPanel } from './components/InspectorPanel.tsx';
import { type MainMenuTab, MenuPanel, type TextSubTab } from './components/MenuPanel.tsx';
import { PreviewPanel } from './components/PreviewPanel.tsx';
import { ProjectsModal } from './components/ProjectsModal.tsx';
import { ShortcutsModal } from './components/ShortcutsModal.tsx';
import { TimelinePanel } from './components/TimelinePanel.tsx';
import { TopBar } from './components/TopBar.tsx';
import { BUILTIN_BRAND_KITS } from './data/brandKits.ts';
import { BUILTIN_TEMPLATES } from './data/captionTemplates.ts';
import type { MotionGraphicTemplateDef } from './data/motionTemplates.ts';
import {
  checkHealth,
  deleteProjectApi,
  detectSilenceApi,
  listBgmApi,
  listCustomFontsApi,
  listExportsApi,
  listOverlayImagesApi,
  listProjectsApi,
  listSfxApi,
  listVideos,
  loadBrandKitsApi,
  loadPresetsApi,
  loadProjectByIdApi,
  registerLoadedFont,
  saveBrandKitsApi,
  savePresetsApi,
  saveProjectApi,
  transcribeVideoApi,
  uploadBgmApi,
  uploadCustomFontApi,
  uploadOverlayImageApi,
  uploadSfxApi,
  uploadVideoFile,
} from './lib/api.ts';
import { audioEngine } from './lib/audioEngine.ts';
import {
  type AutoDirectorSuggestion,
  analyzeTranscriptForDirector,
} from './lib/autoDirector.ts';
import {
  createDemoProject,
  DEMO_SFX_ASSETS,
  DEMO_VIDEO_META,
  IS_STATIC_DEMO,
} from './lib/demoData.ts';
import { cutTimelineRanges, findFillerCueIds } from './lib/scriptEditor.ts';
import {
  generateAutoSfxEvents,
  getClipSpans,
  getTotalTimelineDuration,
  mapSourceCuesToTimeline,
  timelineToSource,
} from './lib/timeMapping.ts';
import {
  type AudioClip,
  type BgmAsset,
  type BrandKit,
  type CameraKeyframe,
  type CaptionCue,
  type CaptionTemplateStyle,
  type CustomFontAsset,
  DEFAULT_AUTO_SFX,
  DEFAULT_CAMERA,
  DEFAULT_CLIPPER,
  DEFAULT_COLOR_GRADE,
  type OverlayImageAsset,
  type OverlayItem,
  type ProjectSummary,
  type RupaKataProject,
  type SfxAsset,
  type SilenceRange,
  type TimelineClip,
  type VideoMeta,
} from './types.ts';

function createInitialProject(): RupaKataProject {
  const defaultTpl = BUILTIN_TEMPLATES[0]; // Panggung (matching screenshot!)
  return {
    id: `rk_${uuidv4().slice(0, 8)}`,
    title: 'Proyek Talking Head Baru',
    updatedAt: new Date().toISOString(),
    video: null,
    clips: [],
    captions: [],
    overlays: [],
    activeTemplateId: defaultTpl.id,
    captionStyle: { ...defaultTpl },
    sfxEvents: [],
    audioClips: [],
    autoSfx: { ...DEFAULT_AUTO_SFX },
    colorGrade: { ...DEFAULT_COLOR_GRADE },
    camera: { ...DEFAULT_CAMERA, keyframes: [] },
    clipper: { ...DEFAULT_CLIPPER },
  };
}

export function App() {
  const [project, setProject] = useState<RupaKataProject>(() =>
    IS_STATIC_DEMO ? createDemoProject() : createInitialProject()
  );
  const [historyPast, setHistoryPast] = useState<RupaKataProject[]>([]);
  const [historyFuture, setHistoryFuture] = useState<RupaKataProject[]>([]);

  // Workspace UI states
  const [mainTab, setMainTab] = useState<MainMenuTab>('teks');
  const [textSubTab, setTextSubTab] = useState<TextSubTab>('template');
  const [inspectorMode, setInspectorMode] = useState<'style' | 'color'>('color');
  const [mobileSheet, setMobileSheet] = useState<null | 'footage' | 'teks' | 'visual' | 'suara' | 'style' | 'color'>(null);
  const [showSafeZone, setShowSafeZone] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [brandKitsOpen, setBrandKitsOpen] = useState(false);
  const [autoDirectorOpen, setAutoDirectorOpen] = useState(false);
  const [demoModal, setDemoModal] = useState<{
    open: boolean;
    reason: 'export' | 'whisper' | 'clipper' | 'info';
  }>({ open: false, reason: 'info' });
  const [directorResult, setDirectorResult] = useState<{
    suggestions: AutoDirectorSuggestion[];
    suggestedKeyframes: CameraKeyframe[];
  }>({ suggestions: [], suggestedKeyframes: [] });
  const [customBrandKits, setCustomBrandKits] = useState<BrandKit[]>([]);
  const [activeBrandKitId, setActiveBrandKitId] = useState<string | undefined>(undefined);
  const [savedProjects, setSavedProjects] = useState<ProjectSummary[]>([]);
  const [savedToast, setSavedToast] = useState(false);
  const [toast, setToast] = useState<{ text: string; type: 'info' | 'ok' | 'err' } | null>(null);

  // Selection states
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [selectedCueId, setSelectedCueId] = useState<string | null>(null);
  const [selectedOverlayId, setSelectedOverlayId] = useState<string | null>(null);
  const [selectedKeyframeId, setSelectedKeyframeId] = useState<string | null>(null);
  const [selectedSfxId, setSelectedSfxId] = useState<string | null>(null);

  // Track toggles
  const [captionsVisible, setCaptionsVisible] = useState(true);
  const [overlay1Visible, setOverlay1Visible] = useState(true);
  const [overlay2Visible, setOverlay2Visible] = useState(true);
  const [sfxMuted, setSfxMuted] = useState(false);
  const [bgmMuted, setBgmMuted] = useState(false);

  // Server capabilities & assets
  const [whisperStatus, setWhisperStatus] = useState<{ available: boolean; modelName: string | null }>({
    available: false,
    modelName: null,
  });
  const [videosLibrary, setVideosLibrary] = useState<VideoMeta[]>([]);
  const [sfxAssets, setSfxAssets] = useState<SfxAsset[]>([]);
  const [bgmAssets, setBgmAssets] = useState<BgmAsset[]>([]);
  const [overlayImages, setOverlayImages] = useState<OverlayImageAsset[]>([]);
  const [customFonts, setCustomFonts] = useState<CustomFontAsset[]>([]);
  const [customPresets, setCustomPresets] = useState<CaptionTemplateStyle[]>([]);
  const [exportsList, setExportsList] = useState<
    Array<{ filename: string; url: string; size: number; createdAt: string }>
  >([]);

  // Async task states
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [detectingSilence, setDetectingSilence] = useState(false);
  const [transcribing, setTranscribing] = useState(false);

  // Clipper preview state
  const [detectedSilences, setDetectedSilences] = useState<SilenceRange[]>([]);
  const [proposedClips, setProposedClips] = useState<Array<{ sourceStart: number; sourceEnd: number }>>([]);
  const [savedSeconds, setSavedSeconds] = useState(0);

  // Single-mount responsive switcher: prevents hidden mobile PreviewPanel from hijacking videoARef/videoBRef!
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : true
  );
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Ping-Pong A/B Double-Buffered Playback engine refs (0ms seamless jump cuts across 50+ Clipper clips!)
  const videoARef = useRef<HTMLVideoElement | null>(null);
  const videoBRef = useRef<HTMLVideoElement | null>(null);
  const [activeVideoSlot, setActiveVideoSlot] = useState<0 | 1>(0);
  const activeSlotRef = useRef<0 | 1>(0);
  const activeClipIdxRef = useRef<number>(0);
  const preloadedClipIdxRef = useRef<number>(-1);
  const isSwitchingClipRef = useRef<boolean>(false);
  const hiddenFileRef = useRef<HTMLInputElement>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const lastTimeRef = useRef(0);
  const firedSfxRef = useRef<Set<string>>(new Set());

  const totalDuration = useMemo(() => getTotalTimelineDuration(project.clips), [project.clips]);
  const clipSpans = useMemo(() => getClipSpans(project.clips), [project.clips]);

  const getVideoEl = useCallback((slot: 0 | 1) => (slot === 0 ? videoARef.current : videoBRef.current), []);

  // Pre-seek standby buffer to the exact start frame of the next clip so cuts never stall or pause!
  const preloadNextClip = useCallback(
    (currentClipIdx: number) => {
      const nextIdx = currentClipIdx + 1;
      if (nextIdx >= clipSpans.length || preloadedClipIdxRef.current === nextIdx) return;
      const standbySlot: 0 | 1 = activeSlotRef.current === 0 ? 1 : 0;
      const standbyVid = getVideoEl(standbySlot);
      if (!standbyVid || standbyVid.readyState < 1) return;
      const nextSpan = clipSpans[nextIdx];
      preloadedClipIdxRef.current = nextIdx;
      standbyVid.pause();
      standbyVid.muted = true;
      standbyVid.playbackRate = nextSpan.clip.speed || 1;
      try {
        if (Math.abs(standbyVid.currentTime - nextSpan.clip.sourceStart) > 0.06) {
          standbyVid.currentTime = nextSpan.clip.sourceStart;
        }
      } catch {
        // ignore if metadata still loading
      }
    },
    [clipSpans, getVideoEl]
  );

  const showNotice = useCallback((text: string, type: 'info' | 'ok' | 'err' = 'info') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 3200);
  }, []);

  // History-tracked project update
  const commitProject = useCallback((updater: (prev: RupaKataProject) => RupaKataProject) => {
    setProject((prev) => {
      const next = updater(prev);
      setHistoryPast((p) => [...p.slice(-24), prev]);
      setHistoryFuture([]);
      return next;
    });
  }, []);

  const handleUndo = useCallback(() => {
    setHistoryPast((past) => {
      if (past.length === 0) return past;
      const previous = past[past.length - 1];
      setHistoryFuture((f) => [project, ...f.slice(0, 24)]);
      setProject(previous);
      return past.slice(0, -1);
    });
  }, [project]);

  const handleRedo = useCallback(() => {
    setHistoryFuture((future) => {
      if (future.length === 0) return future;
      const next = future[0];
      setHistoryPast((p) => [...p.slice(-24), project]);
      setProject(next);
      return future.slice(1);
    });
  }, [project]);

  // Initial load from local backend (or instant zero-API Demo Mode for Vercel/Portfolio!)
  useEffect(() => {
    if (IS_STATIC_DEMO) {
      setWhisperStatus({ available: true, modelName: 'Demo Mode' });
      setSfxAssets(DEMO_SFX_ASSETS);
      setVideosLibrary([DEMO_VIDEO_META]);
      try {
        const storedPresets = localStorage.getItem('rk_demo_presets');
        if (storedPresets) setCustomPresets(JSON.parse(storedPresets));
        const storedKits = localStorage.getItem('rk_demo_kits');
        if (storedKits) setCustomBrandKits(JSON.parse(storedKits));
      } catch {
        // ignore
      }
      return;
    }
    checkHealth()
      .then((h) => setWhisperStatus({ available: h.whisper.available, modelName: h.whisper.modelName }))
      .catch(() => {});
    listVideos().then(setVideosLibrary).catch(() => {});
    listSfxApi()
      .then((list) => {
        setSfxAssets(list);
      })
      .catch(() => {});
    listBgmApi().then(setBgmAssets).catch(() => {});
    listOverlayImagesApi().then(setOverlayImages).catch(() => {});
    listCustomFontsApi()
      .then((fonts) => {
        setCustomFonts(fonts);
        fonts.forEach((f) => registerLoadedFont(f));
      })
      .catch(() => {});
    loadPresetsApi()
      .then((p) => {
        if (p.length > 0) setCustomPresets(p);
      })
      .catch(() => {});
    loadBrandKitsApi()
      .then((k) => {
        if (k.length > 0) setCustomBrandKits(k);
      })
      .catch(() => {});
    listProjectsApi().then(setSavedProjects).catch(() => {});
    listExportsApi().then(setExportsList).catch(() => {});
  }, []);

  // Preload SFX & BGM buffers whenever they change
  useEffect(() => {
    if (project.sfxEvents.length > 0 || project.audioClips.length > 0) {
      audioEngine.preload(project.sfxEvents, project.audioClips).catch(() => {});
    }
  }, [project.sfxEvents, project.audioClips]);

  // Seek helper syncing active A/B buffer to virtual timeline time & pre-buffering next clip
  const seekTo = useCallback(
    (timelineTime: number) => {
      const clamped = Math.max(0, Math.min(totalDuration || 0, timelineTime));
      setCurrentTime(clamped);
      lastTimeRef.current = clamped;
      firedSfxRef.current.clear();
      isSwitchingClipRef.current = false;

      const mapped = timelineToSource(project.clips, clamped);
      const activeVid = getVideoEl(activeSlotRef.current);
      if (activeVid && mapped) {
        activeClipIdxRef.current = mapped.span.index;
        activeVid.currentTime = mapped.sourceTime;
        activeVid.playbackRate = mapped.span.clip.speed || 1;
        activeVid.muted = mapped.span.clip.muted;
        activeVid.volume = Math.min(1, Math.max(0, mapped.span.clip.volume ?? 1));
        preloadedClipIdxRef.current = -1;
        preloadNextClip(mapped.span.index);
      }
      if (isPlaying && !bgmMuted) {
        audioEngine.startBgmFrom(project.audioClips, clamped, totalDuration);
      }
    },
    [project.clips, project.audioClips, totalDuration, isPlaying, bgmMuted, getVideoEl, preloadNextClip]
  );

  // Toggle Play/Pause (attaches BOTH A & B video elements to Web Audio master/VU meter!)
  const togglePlay = useCallback(() => {
    const vidA = videoARef.current;
    const vidB = videoBRef.current;
    if (!vidA || !vidB || !project.video || project.clips.length === 0) return;

    audioEngine.ensureContext();
    audioEngine.attachVideoElement(vidA);
    audioEngine.attachVideoElement(vidB);

    const activeVid = getVideoEl(activeSlotRef.current)!;

    if (isPlaying) {
      vidA.pause();
      vidB.pause();
      audioEngine.stopAllScheduled();
      setIsPlaying(false);
    } else {
      let startAt = currentTime;
      if (startAt >= totalDuration - 0.05) {
        startAt = 0;
        setCurrentTime(0);
      }
      lastTimeRef.current = startAt;
      firedSfxRef.current.clear();
      isSwitchingClipRef.current = false;
      const mapped = timelineToSource(project.clips, startAt);
      if (mapped) {
        activeClipIdxRef.current = mapped.span.index;
        // Avoid redundant decoder seek when already parked at currentTime (prevents resume stutter/freeze!)
        if (Math.abs(activeVid.currentTime - mapped.sourceTime) > 0.06) {
          activeVid.currentTime = mapped.sourceTime;
        }
        activeVid.playbackRate = mapped.span.clip.speed || 1;
        activeVid.muted = mapped.span.clip.muted;
        activeVid.volume = Math.min(1, Math.max(0, mapped.span.clip.volume ?? 1));
        preloadedClipIdxRef.current = -1;
        preloadNextClip(mapped.span.index);
      }
      activeVid.play().catch(() => {});
      if (!bgmMuted) audioEngine.startBgmFrom(project.audioClips, startAt, totalDuration);
      setIsPlaying(true);
    }
  }, [isPlaying, project.video, project.clips, project.audioClips, currentTime, totalDuration, bgmMuted, getVideoEl, preloadNextClip]);

  // Seamless zero-stutter A/B double-buffered playback loop across ANY number of Clipper cuts!
  useEffect(() => {
    if (!isPlaying) return;
    let raf = 0;

    const tick = () => {
      const activeSlot = activeSlotRef.current;
      const activeVid = getVideoEl(activeSlot);
      if (!activeVid || clipSpans.length === 0) {
        setIsPlaying(false);
        return;
      }

      const activeIdx = Math.max(0, Math.min(clipSpans.length - 1, activeClipIdxRef.current));
      const span = clipSpans[activeIdx];
      const prevT = lastTimeRef.current;

      // Keep standby buffer pre-seeked to next cut
      preloadNextClip(activeIdx);

      // Guard against asynchronous seek lag (THE root cause of pausing/skipping on Clipper cuts!)
      if (activeVid.seeking || isSwitchingClipRef.current) {
        raf = requestAnimationFrame(tick);
        return;
      }

      const srcT = activeVid.currentTime;

      // Transition instantaneously to pre-seeked standby buffer when reaching clip end!
      if (srcT >= span.clip.sourceEnd - 0.035 || activeVid.ended) {
        if (activeIdx + 1 < clipSpans.length) {
          const nextIdx = activeIdx + 1;
          const nextSpan = clipSpans[nextIdx];
          const standbySlot: 0 | 1 = activeSlot === 0 ? 1 : 0;
          const standbyVid = getVideoEl(standbySlot);

          if (standbyVid) {
            isSwitchingClipRef.current = true;
            // Ensure standby is parked cleanly at next clip start
            if (Math.abs(standbyVid.currentTime - nextSpan.clip.sourceStart) > 0.12) {
              standbyVid.currentTime = nextSpan.clip.sourceStart;
            }
            standbyVid.playbackRate = nextSpan.clip.speed || 1;
            standbyVid.muted = nextSpan.clip.muted;
            standbyVid.volume = Math.min(1, Math.max(0, nextSpan.clip.volume ?? 1));

            // Instant 0ms visual swap via DOM opacity + play pre-buffered next clip!
            standbyVid.style.opacity = '1';
            standbyVid.style.zIndex = '2';
            activeVid.style.opacity = '0';
            activeVid.style.zIndex = '1';

            const switchGuard = window.setTimeout(() => {
              isSwitchingClipRef.current = false;
            }, 600);
            const playPromise = standbyVid.play();
            if (playPromise) {
              playPromise
                .catch(() => {})
                .finally(() => {
                  window.clearTimeout(switchGuard);
                  isSwitchingClipRef.current = false;
                });
            } else {
              window.clearTimeout(switchGuard);
              isSwitchingClipRef.current = false;
            }

            activeVid.pause();
            activeVid.muted = true;

            activeSlotRef.current = standbySlot;
            activeClipIdxRef.current = nextIdx;
            preloadedClipIdxRef.current = -1;
            setActiveVideoSlot(standbySlot);
            lastTimeRef.current = nextSpan.timelineStart;
            setCurrentTime(nextSpan.timelineStart);

            // Immediately start preloading clip N+2 into the newly idle buffer!
            setTimeout(() => preloadNextClip(nextIdx), 10);
          }
        } else {
          // Reached final end of timeline
          activeVid.pause();
          audioEngine.stopAllScheduled();
          setIsPlaying(false);
          setCurrentTime(totalDuration);
          return;
        }
      } else {
        const speed = Math.max(0.25, span.clip.speed || 1);
        const offset = Math.max(0, srcT - span.clip.sourceStart);
        const newTl = Math.min(span.timelineEnd, span.timelineStart + offset / speed);

        // Fire SFX teks events crossed between prevT and newTl
        if (!sfxMuted) {
          for (const sfx of project.sfxEvents) {
            if (sfx.muted || firedSfxRef.current.has(sfx.id)) continue;
            if (sfx.start >= prevT - 0.02 && sfx.start <= newTl + 0.025) {
              firedSfxRef.current.add(sfx.id);
              audioEngine.playOneShot(sfx.sfxUrl, sfx.volume);
            }
          }
        }

        lastTimeRef.current = newTl;
        setCurrentTime(newTl);
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, clipSpans, totalDuration, project.sfxEvents, sfxMuted, getVideoEl, preloadNextClip]);

  // Select / load video into project
  const loadVideoIntoProject = useCallback(
    (v: VideoMeta) => {
      const fullClip: TimelineClip = {
        id: uuidv4().slice(0, 8),
        sourceStart: 0,
        sourceEnd: v.duration,
        volume: 1,
        muted: false,
        speed: 1,
        zoom: 1,
      };
      commitProject((prev) => ({
        ...prev,
        title: prev.video ? prev.title : v.originalName.replace(/\.[^.]+$/, ''),
        video: v,
        clips: [fullClip],
        captions: [],
        sfxEvents: [],
      }));
      setDetectedSilences([]);
      setProposedClips([]);
      setSavedSeconds(0);
      setSelectedClipId(fullClip.id);
      setCurrentTime(0);
      setIsPlaying(false);
      // Reset A/B double-buffer state cleanly for the new video
      activeSlotRef.current = 0;
      activeClipIdxRef.current = 0;
      preloadedClipIdxRef.current = -1;
      isSwitchingClipRef.current = false;
      setActiveVideoSlot(0);
      if (videoARef.current) {
        videoARef.current.pause();
        videoARef.current.style.opacity = '1';
        videoARef.current.style.zIndex = '2';
      }
      if (videoBRef.current) {
        videoBRef.current.pause();
        videoBRef.current.style.opacity = '0';
        videoBRef.current.style.zIndex = '1';
      }
      showNotice(`Video dimuat: ${v.originalName}`, 'ok');
    },
    [commitProject, showNotice]
  );

  // Upload video handler (client-side private ObjectURL preview in Static Demo Mode!)
  const handleUploadVideo = useCallback(
    async (file: File) => {
      if (IS_STATIC_DEMO) {
        const blobUrl = URL.createObjectURL(file);
        const tempVid = document.createElement('video');
        tempVid.preload = 'metadata';
        tempVid.src = blobUrl;
        tempVid.onloadedmetadata = () => {
          const meta: VideoMeta = {
            id: `local_${uuidv4().slice(0, 6)}`,
            filename: file.name,
            originalName: file.name,
            url: blobUrl,
            duration: Math.max(1, tempVid.duration || 10),
            width: tempVid.videoWidth || 1080,
            height: tempVid.videoHeight || 1920,
            fps: 30,
            hasAudio: true,
            codec: 'local',
            size: file.size,
            waveform: DEMO_VIDEO_META.waveform,
            thumbnails: [],
            createdAt: new Date().toISOString(),
          };
          setVideosLibrary((prev) => [meta, ...prev]);
          loadVideoIntoProject(meta);
          showNotice('Video dimuat privat di browser (tidak di-upload ke server).', 'ok');
        };
        tempVid.onerror = () => showNotice('Format video tidak didukung browser.', 'err');
        return;
      }
      setUploadingVideo(true);
      try {
        const meta = await uploadVideoFile(file);
        setVideosLibrary((prev) => [meta, ...prev.filter((x) => x.id !== meta.id)]);
        loadVideoIntoProject(meta);
        setMainTab('footage');
      } catch (err) {
        showNotice((err as Error).message, 'err');
      } finally {
        setUploadingVideo(false);
      }
    },
    [loadVideoIntoProject, showNotice]
  );

  // Clipper: Detect silence
  const handleDetectSilence = useCallback(async () => {
    if (IS_STATIC_DEMO) {
      setDemoModal({ open: true, reason: 'clipper' });
      return;
    }
    if (!project.video) return;
    setDetectingSilence(true);
    try {
      const res = await detectSilenceApi(project.video.id, {
        thresholdDb: project.clipper.thresholdDb,
        minSilenceSec: project.clipper.minSilenceSec,
        paddingSec: project.clipper.paddingSec,
      });
      setDetectedSilences(res.silences);
      setProposedClips(res.proposedClips);
      setSavedSeconds(res.savedSeconds);
      if (res.silences.length === 0) {
        showNotice('Tidak ada jeda hening panjang yang terdeteksi.', 'info');
      } else {
        showNotice(`${res.silences.length} jeda terdeteksi (hemat ${res.savedSeconds.toFixed(1)}s)`, 'ok');
      }
    } catch (err) {
      showNotice((err as Error).message, 'err');
    } finally {
      setDetectingSilence(false);
    }
  }, [project.video, project.clipper, showNotice]);

  // Clipper: Apply detected cuts to timeline
  const handleApplyAutoClipper = useCallback(() => {
    if (proposedClips.length === 0) return;
    const newClips: TimelineClip[] = proposedClips.map((p) => ({
      id: uuidv4().slice(0, 8),
      sourceStart: p.sourceStart,
      sourceEnd: p.sourceEnd,
      volume: 1,
      muted: false,
      speed: 1,
      zoom: 1,
    }));
    commitProject((prev) => ({
      ...prev,
      clips: newClips,
      // Remap existing captions cleanly onto the new clipped timeline
      captions:
        prev.captions.length > 0 && prev.clips.length === 1 && prev.clips[0].sourceStart === 0
          ? mapSourceCuesToTimeline(prev.captions, newClips)
          : prev.captions,
    }));
    setCurrentTime(0);
    activeClipIdxRef.current = 0;
    preloadedClipIdxRef.current = -1;
    isSwitchingClipRef.current = false;
    setSelectedClipId(newClips[0]?.id || null);
    showNotice(`Clipper diterapkan! ${newClips.length} klip siap diputar mulus.`, 'ok');
  }, [proposedClips, commitProject, showNotice]);

  const handleResetFullVideo = useCallback(() => {
    if (!project.video) return;
    const full: TimelineClip = {
      id: uuidv4().slice(0, 8),
      sourceStart: 0,
      sourceEnd: project.video.duration,
      volume: 1,
      muted: false,
      speed: 1,
      zoom: 1,
    };
    commitProject((prev) => ({ ...prev, clips: [full] }));
    setCurrentTime(0);
    showNotice('Video dikembalikan utuh.', 'info');
  }, [project.video, commitProject, showNotice]);

  // Auto Caption via Whisper lokal (ggml-large-v3-turbo.bin)
  const handleGenerateCaptions = useCallback(
    async (opts: { language: 'auto' | 'id' | 'en'; initialPrompt: string; wordsPerCue: number }) => {
      if (IS_STATIC_DEMO) {
        setDemoModal({ open: true, reason: 'whisper' });
        return;
      }
      if (!project.video) return;
      setTranscribing(true);
      showNotice('Menjalankan Whisper lokal (ID–EN)... mohon tunggu sebentar.', 'info');
      try {
        const res = await transcribeVideoApi(project.video.id, opts);
        const mappedCues = mapSourceCuesToTimeline(res.cues, project.clips);
        const shouldAutoSfx = project.autoSfx.enabled && (project.autoSfx.sfxMode || 'auto') === 'auto';
        const autoSfxEvents = shouldAutoSfx
          ? generateAutoSfxEvents(mappedCues, sfxAssets, project.autoSfx)
          : [];

        commitProject((prev) => ({
          ...prev,
          captions: mappedCues,
          sfxEvents: shouldAutoSfx ? autoSfxEvents : prev.sfxEvents,
        }));
        setMainTab('teks');
        setTextSubTab('fix-typo');
        showNotice(
          shouldAutoSfx
            ? `${mappedCues.length} caption & ${autoSfxEvents.length} SFX teks dibuat (${(res.durationMs / 1000).toFixed(1)}s)!`
            : `${mappedCues.length} caption dibuat (${(res.durationMs / 1000).toFixed(1)}s)! Pilih SFX di tab Suara / Fix Typo.`,
          'ok'
        );
      } catch (err) {
        showNotice((err as Error).message, 'err');
      } finally {
        setTranscribing(false);
      }
    },
    [project.video, project.clips, project.autoSfx, sfxAssets, commitProject, showNotice]
  );

  // Split clip at playhead
  const handleSplitAtPlayhead = useCallback(() => {
    const mapped = timelineToSource(project.clips, currentTime);
    if (!mapped) return;
    const { span, sourceTime } = mapped;
    if (sourceTime - span.clip.sourceStart < 0.12 || span.clip.sourceEnd - sourceTime < 0.12) {
      showNotice('Geser playhead agak ke tengah klip untuk memotong.', 'info');
      return;
    }
    const left: TimelineClip = { ...span.clip, sourceEnd: Math.round(sourceTime * 1000) / 1000 };
    const right: TimelineClip = {
      ...span.clip,
      id: uuidv4().slice(0, 8),
      sourceStart: Math.round(sourceTime * 1000) / 1000,
    };
    commitProject((prev) => {
      const idx = prev.clips.findIndex((c) => c.id === span.clip.id);
      if (idx === -1) return prev;
      const copy = [...prev.clips];
      copy.splice(idx, 1, left, right);
      return { ...prev, clips: copy };
    });
    setSelectedClipId(right.id);
    showNotice('Klip dipotong.', 'ok');
  }, [project.clips, currentTime, commitProject, showNotice]);

  // Trim clip edge
  const handleTrimClip = useCallback(
    (clipId: string, edge: 'left' | 'right', deltaSec: number) => {
      if (!project.video) return;
      const maxDur = project.video.duration;
      setProject((prev) => ({
        ...prev,
        clips: prev.clips.map((c) => {
          if (c.id !== clipId) return c;
          if (edge === 'left') {
            const nextStart = Math.max(0, Math.min(c.sourceEnd - 0.15, c.sourceStart + deltaSec));
            return { ...c, sourceStart: Math.round(nextStart * 1000) / 1000 };
          }
          const nextEnd = Math.min(maxDur, Math.max(c.sourceStart + 0.15, c.sourceEnd + deltaSec));
          return { ...c, sourceEnd: Math.round(nextEnd * 1000) / 1000 };
        }),
      }));
    },
    [project.video]
  );

  const handleDeleteClip = useCallback(
    (clipId: string) => {
      if (project.clips.length <= 1) {
        showNotice('Minimal harus ada 1 klip di timeline.', 'info');
        return;
      }
      commitProject((prev) => ({ ...prev, clips: prev.clips.filter((c) => c.id !== clipId) }));
      setSelectedClipId(null);
    },
    [project.clips.length, commitProject, showNotice]
  );

  const handleDeleteSelected = useCallback(() => {
    if (selectedKeyframeId) {
      commitProject((prev) => ({
        ...prev,
        camera: {
          ...prev.camera,
          keyframes: prev.camera.keyframes.filter((k) => k.id !== selectedKeyframeId),
        },
      }));
      setSelectedKeyframeId(null);
      return;
    }
    if (selectedOverlayId) {
      commitProject((prev) => ({
        ...prev,
        overlays: prev.overlays.filter((o) => o.id !== selectedOverlayId),
      }));
      setSelectedOverlayId(null);
      return;
    }
    if (selectedSfxId) {
      commitProject((prev) => ({ ...prev, sfxEvents: prev.sfxEvents.filter((s) => s.id !== selectedSfxId) }));
      setSelectedSfxId(null);
      return;
    }
    if (selectedCueId) {
      commitProject((prev) => ({ ...prev, captions: prev.captions.filter((c) => c.id !== selectedCueId) }));
      setSelectedCueId(null);
      return;
    }
    if (selectedClipId) {
      handleDeleteClip(selectedClipId);
    }
  }, [selectedKeyframeId, selectedOverlayId, selectedSfxId, selectedCueId, selectedClipId, commitProject, handleDeleteClip]);

  // --- Fase 2: Motion Graphic & Image Overlay handlers ---
  const handleAddMotionGraphic = useCallback(
    (tpl: MotionGraphicTemplateDef, track: 1 | 2) => {
      const start = Math.round(currentTime * 100) / 100;
      const item: OverlayItem = {
        id: uuidv4().slice(0, 8),
        track,
        kind: 'motion-graphic',
        templateId: tpl.id,
        title: tpl.defaultTitle,
        subtitle: tpl.defaultSubtitle,
        badge: tpl.defaultBadge,
        items: tpl.defaultItems ? [...tpl.defaultItems] : undefined,
        accentColor: tpl.defaultAccent,
        start,
        duration: tpl.defaultDuration,
        xPercent: 50,
        yPercent: tpl.defaultYPercent,
        scale: tpl.defaultScale,
        opacity: 1,
      };
      commitProject((prev) => ({ ...prev, overlays: [...prev.overlays, item] }));
      setSelectedOverlayId(item.id);
      setSelectedClipId(null);
      setSelectedCueId(null);
      setSelectedKeyframeId(null);
      setSelectedSfxId(null);
      showNotice(`"${tpl.name}" ditambahkan ke Overlay ${track}.`, 'ok');
    },
    [currentTime, commitProject, showNotice]
  );

  const handleAddOverlayImage = useCallback(
    (img: OverlayImageAsset, track: 1 | 2) => {
      const item: OverlayItem = {
        id: uuidv4().slice(0, 8),
        track,
        kind: 'image',
        imageUrl: img.url,
        title: img.label,
        accentColor: '#6B86FF',
        start: Math.round(currentTime * 100) / 100,
        duration: 2.8,
        xPercent: 50,
        yPercent: 28,
        scale: 0.9,
        opacity: 1,
      };
      commitProject((prev) => ({ ...prev, overlays: [...prev.overlays, item] }));
      setSelectedOverlayId(item.id);
      setSelectedClipId(null);
      setSelectedCueId(null);
      setSelectedKeyframeId(null);
      setSelectedSfxId(null);
      showNotice(`Gambar "${img.label}" ditambahkan ke Overlay ${track}.`, 'ok');
    },
    [currentTime, commitProject, showNotice]
  );

  // --- Manual Pro Cinema Camera Keyframe handlers ---
  const handleAddCameraKeyframeAt = useCallback(
    (time: number) => {
      const kf: CameraKeyframe = {
        id: uuidv4().slice(0, 8),
        time: Math.round(Math.max(0, time) * 100) / 100,
        zoom: 1.25,
        panX: 0,
        panY: 0,
        rotation: 0,
        easing: project.camera.defaultEasing || 'snappy',
        label: 'Keyframe',
      };
      commitProject((prev) => ({
        ...prev,
        camera: {
          ...prev.camera,
          enabled: true,
          keyframes: [...prev.camera.keyframes, kf].sort((a, b) => a.time - b.time),
        },
      }));
      setSelectedKeyframeId(kf.id);
      setSelectedOverlayId(null);
      setSelectedClipId(null);
      setSelectedCueId(null);
      setSelectedSfxId(null);
      showNotice(`Keyframe kamera ditambah di ${kf.time.toFixed(1)}s.`, 'ok');
    },
    [project.camera.defaultEasing, commitProject, showNotice]
  );

  const handleAddCameraShotPreset = useCallback(
    (preset: { label: string; zoom: number; rotation?: number; panX?: number; panY?: number }) => {
      const t = Math.round(Math.max(0, currentTime) * 100) / 100;
      const kf: CameraKeyframe = {
        id: uuidv4().slice(0, 8),
        time: t,
        zoom: preset.zoom,
        panX: preset.panX ?? 0,
        panY: preset.panY ?? 0,
        rotation: preset.rotation ?? 0,
        easing: project.camera.defaultEasing || 'snappy',
        label: preset.label,
      };
      commitProject((prev) => ({
        ...prev,
        camera: {
          ...prev.camera,
          enabled: true,
          keyframes: [...prev.camera.keyframes.filter((k) => Math.abs(k.time - t) > 0.05), kf].sort(
            (a, b) => a.time - b.time
          ),
        },
      }));
      setSelectedKeyframeId(kf.id);
      setSelectedOverlayId(null);
      setSelectedClipId(null);
      setSelectedCueId(null);
      setSelectedSfxId(null);
      showNotice(`Shot "${preset.label}" dipasang di ${t.toFixed(1)}s.`, 'ok');
    },
    [currentTime, project.camera.defaultEasing, commitProject, showNotice]
  );

  // Add manual caption
  const handleAddManualCue = useCallback(() => {
    const start = Math.round(currentTime * 100) / 100;
    const end = Math.min(totalDuration || start + 2, start + 1.8);
    const words = ['Tulis', 'kata', 'highlight'].map((t, i) => ({
      id: uuidv4().slice(0, 8),
      text: t,
      start: Math.round((start + i * 0.5) * 100) / 100,
      end: Math.round((start + (i + 1) * 0.5) * 100) / 100,
      isHighlight: i === 2,
    }));
    const cue: CaptionCue = {
      id: uuidv4().slice(0, 8),
      start,
      end,
      text: words.map((w) => w.text).join(' '),
      words,
    };
    commitProject((prev) => ({
      ...prev,
      captions: [...prev.captions, cue].sort((a, b) => a.start - b.start),
    }));
    setSelectedCueId(cue.id);
    setMainTab('teks');
    setTextSubTab('fix-typo');
  }, [currentTime, totalDuration, commitProject]);

  // Fix Typo handlers
  const handleUpdateCueWord = useCallback((cueId: string, wordId: string, text: string) => {
    setProject((prev) => ({
      ...prev,
      captions: prev.captions.map((c) => {
        if (c.id !== cueId) return c;
        const words = c.words.map((w) => (w.id === wordId ? { ...w, text } : w));
        return { ...c, words, text: words.map((w) => w.text).join(' ') };
      }),
    }));
  }, []);

  const handleToggleWordHighlight = useCallback((cueId: string, wordId: string) => {
    setProject((prev) => ({
      ...prev,
      captions: prev.captions.map((c) => {
        if (c.id !== cueId) return c;
        return {
          ...c,
          words: c.words.map((w) => (w.id === wordId ? { ...w, isHighlight: !w.isHighlight } : w)),
        };
      }),
    }));
  }, []);

  const handleReplaceAllText = useCallback(
    (find: string, replace: string) => {
      let count = 0;
      const needle = find.toLowerCase();
      commitProject((prev) => ({
        ...prev,
        captions: prev.captions.map((c) => {
          const words = c.words.map((w) => {
            if (w.text.toLowerCase().includes(needle)) {
              const regex = new RegExp(find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
              const updated = w.text.replace(regex, replace);
              if (updated !== w.text) count++;
              return { ...w, text: updated };
            }
            return w;
          });
          return { ...c, words, text: words.map((w) => w.text).join(' ') };
        }),
      }));
      return count;
    },
    [commitProject]
  );

  // Move caption cue along timeline
  const handleMoveCue = useCallback((cueId: string, newStart: number) => {
    setProject((prev) => ({
      ...prev,
      captions: prev.captions.map((c) => {
        if (c.id !== cueId) return c;
        const delta = newStart - c.start;
        return {
          ...c,
          start: Math.max(0, newStart),
          end: Math.max(0.2, c.end + delta),
          words: c.words.map((w) => ({
            ...w,
            start: Math.max(0, w.start + delta),
            end: Math.max(0.05, w.end + delta),
          })),
        };
      }),
    }));
  }, []);

  // Template & Preset handlers
  const handleApplyTemplate = useCallback((tpl: CaptionTemplateStyle) => {
    setProject((prev) => ({
      ...prev,
      activeTemplateId: tpl.id,
      captionStyle: {
        ...tpl,
        // Preserve user's vertical position override lightly if wanted, or apply template fully
      },
    }));
  }, []);

  const handleSaveCustomPreset = useCallback(
    (name: string) => {
      const preset: CaptionTemplateStyle = {
        ...project.captionStyle,
        id: `custom_${uuidv4().slice(0, 6)}`,
        name,
        isCustom: true,
        sampleLines: ['Bahwa gue', 'lihat', 'proyeksi gue'],
      };
      const updated = [preset, ...customPresets];
      setCustomPresets(updated);
      if (IS_STATIC_DEMO) {
        try { localStorage.setItem('rk_demo_presets', JSON.stringify(updated)); } catch { /* ignore */ }
      } else {
        savePresetsApi(updated).catch(() => {});
      }
      setProject((prev) => ({ ...prev, activeTemplateId: preset.id }));
      showNotice(`Gaya "${name}" disimpan ke Punya saya!`, 'ok');
    },
    [project.captionStyle, customPresets, showNotice]
  );

  const handleDeleteCustomPreset = useCallback(
    (id: string) => {
      const updated = customPresets.filter((p) => p.id !== id);
      setCustomPresets(updated);
      savePresetsApi(updated).catch(() => {});
    },
    [customPresets]
  );

  // Audio / SFX handlers (Auto SFX & Manual per-caption!)
  const handleRegenerateAutoSfx = useCallback(() => {
    const events = generateAutoSfxEvents(project.captions, sfxAssets, { ...project.autoSfx, enabled: true });
    commitProject((prev) => ({ ...prev, sfxEvents: events }));
    showNotice(`${events.length} SFX teks diperbarui!`, 'ok');
  }, [project.captions, project.autoSfx, sfxAssets, commitProject, showNotice]);

  const handleSetCueSfx = useCallback(
    (cueId: string, sfxId: string | null) => {
      const cue = project.captions.find((c) => c.id === cueId);
      if (!cue) return;
      commitProject((prev) => {
        const filtered = prev.sfxEvents.filter((e) => !(e.cueId === cueId && !e.isHighlightAccent));
        if (!sfxId) return { ...prev, sfxEvents: filtered };
        const asset = sfxAssets.find((s) => s.id === sfxId);
        if (!asset) return { ...prev, sfxEvents: filtered };
        const evt = {
          id: uuidv4().slice(0, 8),
          cueId,
          sfxId: asset.id,
          sfxUrl: asset.url,
          label: asset.label,
          start: Math.round(Math.max(0, cue.start) * 1000) / 1000,
          duration: asset.duration,
          volume: prev.autoSfx.volume,
          isHighlightAccent: false,
        };
        return {
          ...prev,
          sfxEvents: [...filtered, evt].sort((a, b) => a.start - b.start),
        };
      });
    },
    [project.captions, sfxAssets, commitProject]
  );

  const handleClearAllSfxEvents = useCallback(() => {
    commitProject((prev) => ({ ...prev, sfxEvents: [] }));
    setSelectedSfxId(null);
    showNotice('Semua SFX teks dikosongkan.', 'info');
  }, [commitProject, showNotice]);

  const handleAddSfxAtPlayhead = useCallback(
    (asset: SfxAsset) => {
      const evt = {
        id: uuidv4().slice(0, 8),
        sfxId: asset.id,
        sfxUrl: asset.url,
        label: asset.label,
        start: Math.round(currentTime * 100) / 100,
        duration: asset.duration,
        volume: 0.65,
      };
      commitProject((prev) => ({
        ...prev,
        sfxEvents: [...prev.sfxEvents, evt].sort((a, b) => a.start - b.start),
      }));
      audioEngine.audition(asset.url, 0.7);
      showNotice(`SFX "${asset.label}" ditambahkan.`, 'ok');
    },
    [currentTime, commitProject, showNotice]
  );

  const handleAddBgmToTimeline = useCallback(
    (asset: BgmAsset) => {
      const clip: AudioClip = {
        id: uuidv4().slice(0, 8),
        label: asset.label,
        url: asset.url,
        start: 0,
        sourceStart: 0,
        duration: Math.max(10, totalDuration || 30),
        volume: 0.22,
        fadeIn: 0.4,
        fadeOut: 1.2,
      };
      commitProject((prev) => ({ ...prev, audioClips: [...prev.audioClips, clip] }));
      showNotice(`BGM "${asset.label}" masuk ke track Suara 1.`, 'ok');
    },
    [totalDuration, commitProject, showNotice]
  );

  // --- Fase 3: Text-Based Editing (ala Descript) ---
  const handleCutCueFromVideo = useCallback(
    (cueId: string) => {
      const cue = project.captions.find((c) => c.id === cueId);
      if (!cue) return;
      const res = cutTimelineRanges({
        clips: project.clips,
        captions: project.captions,
        sfxEvents: project.sfxEvents,
        overlays: project.overlays,
        keyframes: project.camera.keyframes,
        audioClips: project.audioClips,
        ranges: [{ start: cue.start, end: cue.end }],
      });
      if (res.removedSeconds <= 0) {
        showNotice('Tidak bisa menghapus seluruh sisa video.', 'info');
        return;
      }
      commitProject((prev) => ({
        ...prev,
        clips: res.clips,
        captions: res.captions,
        sfxEvents: res.sfxEvents,
        overlays: res.overlays,
        audioClips: res.audioClips,
        camera: { ...prev.camera, keyframes: res.keyframes },
      }));
      activeClipIdxRef.current = 0;
      preloadedClipIdxRef.current = -1;
      setSelectedCueId(null);
      showNotice(`"${cue.text}" dipotong dari video (−${res.removedSeconds.toFixed(1)}s).`, 'ok');
    },
    [project, commitProject, showNotice]
  );

  const handleCutAllFillers = useCallback(() => {
    const { fullFillerCueIds } = findFillerCueIds(project.captions);
    if (fullFillerCueIds.size === 0) {
      showNotice('Tidak ada filler ("eee/emm/anu") yang terdeteksi.', 'info');
      return;
    }
    const ranges = project.captions
      .filter((c) => fullFillerCueIds.has(c.id))
      .map((c) => ({ start: c.start, end: c.end }));
    const res = cutTimelineRanges({
      clips: project.clips,
      captions: project.captions,
      sfxEvents: project.sfxEvents,
      overlays: project.overlays,
      keyframes: project.camera.keyframes,
      audioClips: project.audioClips,
      ranges,
    });
    commitProject((prev) => ({
      ...prev,
      clips: res.clips,
      captions: res.captions,
      sfxEvents: res.sfxEvents,
      overlays: res.overlays,
      audioClips: res.audioClips,
      camera: { ...prev.camera, keyframes: res.keyframes },
    }));
    activeClipIdxRef.current = 0;
    preloadedClipIdxRef.current = -1;
    showNotice(`${fullFillerCueIds.size} filler dibuang (−${res.removedSeconds.toFixed(1)}s).`, 'ok');
  }, [project, commitProject, showNotice]);

  // --- Fase 3: 1-Klik Auto-Director UGC ---
  const handleOpenAutoDirector = useCallback(() => {
    const activeKit = [...BUILTIN_BRAND_KITS, ...customBrandKits].find((k) => k.id === activeBrandKitId);
    const result = analyzeTranscriptForDirector(
      project.captions,
      totalDuration || 10,
      activeKit?.accentColor || project.captionStyle.highlightColor || '#6B86FF',
      activeKit?.lowerThirdRole || '@bagasstudio.lab'
    );
    setDirectorResult(result);
    setAutoDirectorOpen(true);
  }, [project.captions, project.captionStyle.highlightColor, totalDuration, customBrandKits, activeBrandKitId]);

  const handleApplyAutoDirector = useCallback(
    (selected: AutoDirectorSuggestion[], includeCamera: boolean) => {
      commitProject((prev) => ({
        ...prev,
        overlays: [...prev.overlays, ...selected.map((s) => s.overlay)],
        camera:
          includeCamera && directorResult.suggestedKeyframes.length > 0
            ? {
                ...prev.camera,
                enabled: true,
                keyframes: [...prev.camera.keyframes, ...directorResult.suggestedKeyframes].sort(
                  (a, b) => a.time - b.time
                ),
              }
            : prev.camera,
      }));
      showNotice(
        `Auto-Director: ${selected.length} motion graphic ditambahkan${includeCamera ? ' + keyframe kamera' : ''}!`,
        'ok'
      );
    },
    [directorResult.suggestedKeyframes, commitProject, showNotice]
  );

  // --- Fase 3: Brand Kit ("Resep Gaya" Multi-Klien) ---
  const allBrandKits = useMemo(
    () => [...BUILTIN_BRAND_KITS, ...customBrandKits],
    [customBrandKits]
  );

  const handleApplyBrandKit = useCallback(
    (kit: BrandKit) => {
      commitProject((prev) => ({
        ...prev,
        activeTemplateId: kit.captionStyle.id,
        captionStyle: { ...kit.captionStyle },
        colorGrade: { ...kit.colorGrade },
        autoSfx: { ...kit.autoSfx },
        camera: {
          ...prev.camera,
          defaultEasing: kit.cameraDefaultEasing,
          moveCaptions: kit.cameraMoveCaptions,
        },
        sfxEvents:
          kit.autoSfx.enabled && kit.autoSfx.sfxMode === 'auto' && prev.captions.length > 0
            ? generateAutoSfxEvents(prev.captions, sfxAssets, kit.autoSfx)
            : prev.sfxEvents,
      }));
      setActiveBrandKitId(kit.id);
      showNotice(`Resep "${kit.name}" diterapkan!`, 'ok');
    },
    [sfxAssets, commitProject, showNotice]
  );

  const handleSaveCurrentAsKit = useCallback(
    (name: string, clientTag: string) => {
      const kit: BrandKit = {
        id: `bk_${uuidv4().slice(0, 6)}`,
        name,
        clientTag,
        accentColor: project.captionStyle.highlightColor || '#6B86FF',
        captionStyle: { ...project.captionStyle },
        colorGrade: { ...project.colorGrade },
        autoSfx: { ...project.autoSfx },
        cameraDefaultEasing: project.camera.defaultEasing,
        cameraMoveCaptions: project.camera.moveCaptions,
        updatedAt: new Date().toISOString(),
      };
      const updated = [kit, ...customBrandKits];
      setCustomBrandKits(updated);
      setActiveBrandKitId(kit.id);
      if (IS_STATIC_DEMO) {
        try { localStorage.setItem('rk_demo_kits', JSON.stringify(updated)); } catch { /* ignore */ }
      } else {
        saveBrandKitsApi(updated).catch(() => {});
      }
      showNotice(`Resep Gaya "${name}" disimpan!`, 'ok');
    },
    [project, customBrandKits, showNotice]
  );

  const handleDeleteBrandKit = useCallback(
    (id: string) => {
      const updated = customBrandKits.filter((k) => k.id !== id);
      setCustomBrandKits(updated);
      saveBrandKitsApi(updated).catch(() => {});
      if (activeBrandKitId === id) setActiveBrandKitId(undefined);
    },
    [customBrandKits, activeBrandKitId]
  );

  // --- Fase 3: Multi-Project Manager ---
  const handleSaveProject = useCallback(async () => {
    if (IS_STATIC_DEMO) {
      try {
        localStorage.setItem('rk_demo_saved_project', JSON.stringify(project));
        setSavedToast(true);
        setTimeout(() => setSavedToast(false), 1800);
      } catch {
        // ignore
      }
      return;
    }
    try {
      await saveProjectApi(project);
      listProjectsApi().then(setSavedProjects).catch(() => {});
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 1800);
    } catch {
      showNotice('Gagal menyimpan proyek.', 'err');
    }
  }, [project, showNotice]);

  const handleOpenProjectById = useCallback(
    async (id: string) => {
      try {
        const loaded = await loadProjectByIdApi(id);
        setProject({
          ...createInitialProject(),
          ...loaded,
          overlays: loaded.overlays || [],
          camera: { ...DEFAULT_CAMERA, ...(loaded.camera || {}), keyframes: loaded.camera?.keyframes || [] },
          autoSfx: { ...DEFAULT_AUTO_SFX, ...(loaded.autoSfx || {}) },
        });
        setCurrentTime(0);
        activeClipIdxRef.current = 0;
        preloadedClipIdxRef.current = -1;
        setIsPlaying(false);
        showNotice(`Proyek "${loaded.title}" dimuat.`, 'ok');
      } catch (err) {
        showNotice((err as Error).message, 'err');
      }
    },
    [showNotice]
  );

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveProject();
      } else if (e.key.toLowerCase() === 's' && !e.metaKey && !e.ctrlKey) {
        handleSplitAtPlayhead();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        handleDeleteSelected();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        seekTo(currentTime - (e.shiftKey ? 1 : 0.1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        seekTo(currentTime + (e.shiftKey ? 1 : 0.1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePlay, handleUndo, handleRedo, handleSaveProject, handleSplitAtPlayhead, handleDeleteSelected, seekTo, currentTime]);

  const activeClip = useMemo(
    () => project.clips.find((c) => c.id === selectedClipId) || null,
    [project.clips, selectedClipId]
  );
  const activeSfx = useMemo(
    () => project.sfxEvents.find((s) => s.id === selectedSfxId) || null,
    [project.sfxEvents, selectedSfxId]
  );
  const activeOverlay = useMemo(
    () => project.overlays.find((o) => o.id === selectedOverlayId) || null,
    [project.overlays, selectedOverlayId]
  );
  const activeKeyframe = useMemo(
    () => project.camera.keyframes.find((k) => k.id === selectedKeyframeId) || null,
    [project.camera.keyframes, selectedKeyframeId]
  );
  const visibleOverlays = useMemo(
    () =>
      project.overlays.filter(
        (o) => (o.track === 1 && overlay1Visible) || (o.track === 2 && overlay2Visible)
      ),
    [project.overlays, overlay1Visible, overlay2Visible]
  );
  const currentSpan = useMemo(
    () => timelineToSource(project.clips, currentTime),
    [project.clips, currentTime]
  );

  const handlePrevCue = () => {
    const prev = [...project.captions].reverse().find((c) => c.start < currentTime - 0.15);
    if (prev) seekTo(prev.start);
    else seekTo(0);
  };
  const handleNextCue = () => {
    const next = project.captions.find((c) => c.start > currentTime + 0.15);
    if (next) seekTo(next.start);
  };

  const menuPanelEl = (
    <MenuPanel
      mainTab={mainTab}
      onMainTabChange={setMainTab}
      textSubTab={textSubTab}
      onTextSubTabChange={setTextSubTab}
      video={project.video}
      videosLibrary={videosLibrary}
      onSelectVideo={loadVideoIntoProject}
      onUploadVideo={handleUploadVideo}
      uploadingVideo={uploadingVideo}
      clipper={project.clipper}
      onChangeClipper={(patch) =>
        setProject((p) => ({ ...p, clipper: { ...p.clipper, ...patch } }))
      }
      detectedSilences={detectedSilences}
      proposedClipsCount={proposedClips.length}
      savedSeconds={savedSeconds}
      detectingSilence={detectingSilence}
      onDetectSilence={handleDetectSilence}
      onApplyAutoClipper={handleApplyAutoClipper}
      onResetFullVideo={handleResetFullVideo}
      whisperAvailable={whisperStatus.available}
      whisperModelName={whisperStatus.modelName}
      transcribing={transcribing}
      onGenerateCaptions={handleGenerateCaptions}
      captions={project.captions}
      selectedCueId={selectedCueId}
      onSelectCue={(id, t) => {
        setSelectedCueId(id);
        setSelectedClipId(null);
        setSelectedSfxId(null);
        if (t !== undefined) seekTo(t);
      }}
      onAddManualCue={handleAddManualCue}
      onDeleteCue={(id) =>
        commitProject((p) => ({ ...p, captions: p.captions.filter((c) => c.id !== id) }))
      }
      onCutCueFromVideo={handleCutCueFromVideo}
      onCutAllFillers={handleCutAllFillers}
      onUpdateCueWord={handleUpdateCueWord}
      onToggleWordHighlight={handleToggleWordHighlight}
      onReplaceAllText={handleReplaceAllText}
      onClearAllCaptions={() =>
        commitProject((p) => ({ ...p, captions: [], sfxEvents: [] }))
      }
      templates={BUILTIN_TEMPLATES}
      customPresets={customPresets}
      activeTemplateId={project.activeTemplateId}
      captionStyle={project.captionStyle}
      onApplyTemplate={(tpl) => {
        handleApplyTemplate(tpl);
        setInspectorMode('style');
      }}
      onChangeCaptionStyle={(patch) =>
        setProject((p) => ({ ...p, captionStyle: { ...p.captionStyle, ...patch } }))
      }
      onSaveCustomPreset={handleSaveCustomPreset}
      onDeleteCustomPreset={handleDeleteCustomPreset}
      customFonts={customFonts}
      onUploadFont={async (file) => {
        try {
          const font = await uploadCustomFontApi(file);
          await registerLoadedFont(font);
          setCustomFonts((prev) => [...prev.filter((x) => x.filename !== font.filename), font]);
          showNotice(`Font "${font.name}" siap dipakai!`, 'ok');
        } catch (err) {
          showNotice((err as Error).message, 'err');
        }
      }}
      camera={project.camera}
      onChangeCamera={(patch) =>
        setProject((p) => ({ ...p, camera: { ...p.camera, ...patch } }))
      }
      onAddCameraKeyframeAtPlayhead={() => handleAddCameraKeyframeAt(currentTime)}
      onAddCameraShotPreset={handleAddCameraShotPreset}
      onClearCameraKeyframes={() => {
        commitProject((p) => ({ ...p, camera: { ...p.camera, keyframes: [] } }));
        setSelectedKeyframeId(null);
      }}
      onSelectCameraKeyframe={(id, t) => {
        setSelectedKeyframeId(id);
        setSelectedOverlayId(null);
        setSelectedClipId(null);
        setSelectedCueId(null);
        setSelectedSfxId(null);
        seekTo(t);
      }}
      overlayImages={overlayImages}
      onAddMotionGraphic={handleAddMotionGraphic}
      onAddOverlayImage={handleAddOverlayImage}
      onUploadOverlayImage={async (file) => {
        try {
          const img = await uploadOverlayImageApi(file);
          setOverlayImages((prev) => [...prev.filter((x) => x.filename !== img.filename), img]);
          showNotice(`Gambar "${img.label}" siap dipakai di Overlay!`, 'ok');
        } catch (err) {
          showNotice((err as Error).message, 'err');
        }
      }}
      onOpenAutoDirector={handleOpenAutoDirector}
      sfxAssets={sfxAssets}
      sfxEvents={project.sfxEvents}
      bgmAssets={bgmAssets}
      autoSfx={project.autoSfx}
      onChangeAutoSfx={(patch) =>
        setProject((p) => ({ ...p, autoSfx: { ...p.autoSfx, ...patch } }))
      }
      onRegenerateAutoSfx={handleRegenerateAutoSfx}
      onSetCueSfx={handleSetCueSfx}
      onClearAllSfxEvents={handleClearAllSfxEvents}
      onAddSfxAtPlayhead={handleAddSfxAtPlayhead}
      onUploadSfx={async (file) => {
        try {
          const updated = await uploadSfxApi(file);
          setSfxAssets(updated);
          showNotice(`SFX "${file.name}" berhasil ditambahkan.`, 'ok');
        } catch (err) {
          showNotice((err as Error).message, 'err');
        }
      }}
      onAddBgmToTimeline={handleAddBgmToTimeline}
      onUploadBgm={async (file) => {
        try {
          const bgm = await uploadBgmApi(file);
          setBgmAssets((prev) => [...prev.filter((x) => x.filename !== bgm.filename), bgm]);
          showNotice(`BGM "${bgm.label}" berhasil diupload.`, 'ok');
        } catch (err) {
          showNotice((err as Error).message, 'err');
        }
      }}
      exportsList={exportsList}
      onOpenExport={() => {
        if (IS_STATIC_DEMO) setDemoModal({ open: true, reason: 'export' });
        else setExportOpen(true);
      }}
      onRefreshExports={() => listExportsApi().then(setExportsList).catch(() => {})}
    />
  );

  const previewPanelEl = (
    <PreviewPanel
      video={project.video}
      videoARef={videoARef}
      videoBRef={videoBRef}
      activeVideoSlot={activeVideoSlot}
      currentTime={currentTime}
      totalDuration={totalDuration}
      isPlaying={isPlaying}
      onTogglePlay={togglePlay}
      onSeek={seekTo}
      onPrevCue={handlePrevCue}
      onNextCue={handleNextCue}
      captions={captionsVisible ? project.captions : []}
      overlays={visibleOverlays}
      captionStyle={project.captionStyle}
      colorGrade={project.colorGrade}
      camera={project.camera}
      activeClipZoom={currentSpan?.span.clip.zoom || 1}
      isKeyframeSelected={Boolean(activeKeyframe)}
      onInteractiveCameraChange={(patch) => {
        if (!selectedKeyframeId) return;
        setProject((p) => ({
          ...p,
          camera: {
            ...p.camera,
            keyframes: p.camera.keyframes.map((k) =>
              k.id === selectedKeyframeId ? { ...k, ...patch } : k
            ),
          },
        }));
      }}
      showSafeZone={showSafeZone}
      onToggleSafeZone={() => setShowSafeZone((s) => !s)}
      onUploadClick={() => hiddenFileRef.current?.click()}
    />
  );

  const inspectorPanelEl = (
    <InspectorPanel
      activeSubMode={inspectorMode}
      onSubModeChange={setInspectorMode}
      captionStyle={project.captionStyle}
      onChangeCaptionStyle={(patch) =>
        setProject((p) => ({ ...p, captionStyle: { ...p.captionStyle, ...patch } }))
      }
      colorGrade={project.colorGrade}
      onChangeColorGrade={(patch) =>
        setProject((p) => ({ ...p, colorGrade: { ...p.colorGrade, ...patch } }))
      }
      selectedClip={activeClip}
      onUpdateClip={(clipId, patch) =>
        setProject((p) => ({
          ...p,
          clips: p.clips.map((c) => (c.id === clipId ? { ...c, ...patch } : c)),
        }))
      }
      onDeleteClip={handleDeleteClip}
      selectedSfx={activeSfx}
      onUpdateSfx={(id, patch) =>
        setProject((p) => ({
          ...p,
          sfxEvents: p.sfxEvents.map((s) => (s.id === id ? { ...s, ...patch } : s)),
        }))
      }
      onDeleteSfx={(id) => {
        commitProject((p) => ({ ...p, sfxEvents: p.sfxEvents.filter((s) => s.id !== id) }));
        setSelectedSfxId(null);
      }}
      selectedOverlay={activeOverlay}
      onUpdateOverlay={(id, patch) =>
        setProject((p) => ({
          ...p,
          overlays: p.overlays.map((o) => (o.id === id ? { ...o, ...patch } : o)),
        }))
      }
      onDeleteOverlay={(id) => {
        commitProject((p) => ({ ...p, overlays: p.overlays.filter((o) => o.id !== id) }));
        setSelectedOverlayId(null);
      }}
      selectedKeyframe={activeKeyframe}
      onUpdateKeyframe={(id, patch) =>
        setProject((p) => ({
          ...p,
          camera: {
            ...p.camera,
            keyframes: p.camera.keyframes.map((k) => (k.id === id ? { ...k, ...patch } : k)),
          },
        }))
      }
      onDeleteKeyframe={(id) => {
        commitProject((p) => ({
          ...p,
          camera: {
            ...p.camera,
            keyframes: p.camera.keyframes.filter((k) => k.id !== id),
          },
        }));
        setSelectedKeyframeId(null);
      }}
    />
  );

  const timelinePanelEl = (
    <TimelinePanel
      video={project.video}
      clips={project.clips}
      captions={project.captions}
      overlays={project.overlays}
      cameraKeyframes={project.camera.keyframes}
      sfxEvents={project.sfxEvents}
      audioClips={project.audioClips}
      currentTime={currentTime}
      totalDuration={totalDuration}
      isPlaying={isPlaying}
      onSeek={seekTo}
      selectedClipId={selectedClipId}
      onSelectClip={(id) => {
        setSelectedClipId(id);
        setSelectedCueId(null);
        setSelectedOverlayId(null);
        setSelectedKeyframeId(null);
        setSelectedSfxId(null);
      }}
      selectedCueId={selectedCueId}
      onSelectCue={(id) => {
        setSelectedCueId(id);
        setSelectedClipId(null);
        setSelectedOverlayId(null);
        setSelectedKeyframeId(null);
        setSelectedSfxId(null);
      }}
      selectedOverlayId={selectedOverlayId}
      onSelectOverlay={(id) => {
        setSelectedOverlayId(id);
        setSelectedClipId(null);
        setSelectedCueId(null);
        setSelectedKeyframeId(null);
        setSelectedSfxId(null);
      }}
      selectedKeyframeId={selectedKeyframeId}
      onSelectKeyframe={(id) => {
        setSelectedKeyframeId(id);
        setSelectedClipId(null);
        setSelectedCueId(null);
        setSelectedOverlayId(null);
        setSelectedSfxId(null);
      }}
      selectedSfxId={selectedSfxId}
      onSelectSfx={(id) => {
        setSelectedSfxId(id);
        setSelectedClipId(null);
        setSelectedCueId(null);
        setSelectedOverlayId(null);
        setSelectedKeyframeId(null);
      }}
      onSplitAtPlayhead={handleSplitAtPlayhead}
      onDeleteSelected={handleDeleteSelected}
      onAddCaptionAtPlayhead={handleAddManualCue}
      onOpenClipper={() => {
        setMainTab('footage');
        setProject((p) => ({ ...p, clipper: { ...p.clipper, mode: 'auto' } }));
        setMobileSheet('footage');
      }}
      onOpenAutoCaption={() => {
        setMainTab('teks');
        setTextSubTab('caption');
        setMobileSheet('teks');
      }}
      onTrimClip={handleTrimClip}
      onMoveCue={handleMoveCue}
      onMoveOverlay={(id, t) =>
        setProject((p) => ({
          ...p,
          overlays: p.overlays.map((o) => (o.id === id ? { ...o, start: t } : o)),
        }))
      }
      onResizeOverlay={(id, d) =>
        setProject((p) => ({
          ...p,
          overlays: p.overlays.map((o) =>
            o.id === id ? { ...o, duration: Math.max(0.5, Math.round((o.duration + d) * 100) / 100) } : o
          ),
        }))
      }
      onMoveKeyframe={(id, t) =>
        setProject((p) => ({
          ...p,
          camera: {
            ...p.camera,
            keyframes: p.camera.keyframes.map((k) => (k.id === id ? { ...k, time: t } : k)),
          },
        }))
      }
      onDoubleClickCameraTrack={handleAddCameraKeyframeAt}
      onMoveSfx={(id, t) =>
        setProject((p) => ({
          ...p,
          sfxEvents: p.sfxEvents.map((s) => (s.id === id ? { ...s, start: t } : s)),
        }))
      }
      onMoveAudioClip={(id, t) =>
        setProject((p) => ({
          ...p,
          audioClips: p.audioClips.map((a) => (a.id === id ? { ...a, start: t } : a)),
        }))
      }
      captionsVisible={captionsVisible}
      onToggleCaptionsVisible={() => setCaptionsVisible((v) => !v)}
      overlay1Visible={overlay1Visible}
      onToggleOverlay1Visible={() => setOverlay1Visible((v) => !v)}
      overlay2Visible={overlay2Visible}
      onToggleOverlay2Visible={() => setOverlay2Visible((v) => !v)}
      sfxMuted={sfxMuted}
      onToggleSfxMuted={() => setSfxMuted((m) => !m)}
      bgmMuted={bgmMuted}
      onToggleBgmMuted={() => setBgmMuted((m) => !m)}
    />
  );

  const handleMobileTabClick = (tab: 'footage' | 'teks' | 'visual' | 'suara' | 'style' | 'color') => {
    if (mobileSheet === tab) {
      setMobileSheet(null);
      return;
    }
    if (tab === 'style' || tab === 'color') {
      setInspectorMode(tab);
    } else {
      setMainTab(tab);
    }
    setMobileSheet(tab);
  };

  return (
    <div className="h-dvh w-screen flex flex-col bg-[#080a0f] text-[#eaf0fb] overflow-hidden">
      {/* Hidden quick video upload */}
      <input
        ref={hiddenFileRef}
        type="file"
        accept="video/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleUploadVideo(f);
          e.target.value = '';
        }}
      />

      {/* Top Navigation Bar */}
      <TopBar
        projectTitle={project.title}
        onTitleChange={(title) => setProject((p) => ({ ...p, title }))}
        onUploadClick={() => hiddenFileRef.current?.click()}
        onSaveProject={handleSaveProject}
        onOpenProjects={() => {
          listProjectsApi().then(setSavedProjects).catch(() => {});
          setProjectsOpen(true);
        }}
        onOpenBrandKits={() => setBrandKitsOpen(true)}
        savedToast={savedToast}
        canUndo={historyPast.length > 0}
        canRedo={historyFuture.length > 0}
        onUndo={handleUndo}
        onRedo={handleRedo}
        showSafeZone={showSafeZone}
        onToggleSafeZone={() => setShowSafeZone((s) => !s)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onOpenExport={() => {
          if (IS_STATIC_DEMO) setDemoModal({ open: true, reason: 'export' });
          else setExportOpen(true);
        }}
        hasVideo={Boolean(project.video)}
        whisperModel={whisperStatus.modelName}
        isDemoMode={IS_STATIC_DEMO}
        onOpenDemoInfo={() => setDemoModal({ open: true, reason: 'info' })}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed top-14 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl text-[11.5px] font-medium shadow-xl border backdrop-blur-md transition max-w-[540px] max-h-24 overflow-y-auto break-words text-center ${
            toast.type === 'ok'
              ? 'bg-emerald-950/90 border-emerald-500/40 text-emerald-200'
              : toast.type === 'err'
                ? 'bg-rose-950/95 border-rose-500/40 text-rose-200'
                : 'bg-[#151b2d]/95 border-[#384673] text-[#e2e9fc]'
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Single-mounted responsive layout: guarantees only ONE PreviewPanel/videoA/videoB exists in DOM */}
      {isDesktop ? (
        <main className="flex flex-1 min-h-0 flex-col gap-2 p-2 overflow-hidden">
          <div className="flex-1 min-h-0 grid grid-cols-12 gap-2">
            <div className="col-span-4 min-w-0 min-h-0 h-full">{menuPanelEl}</div>
            <div className="col-span-5 min-w-0 min-h-0 h-full">{previewPanelEl}</div>
            <div className="col-span-3 min-w-0 min-h-0 h-full">{inspectorPanelEl}</div>
          </div>
          <div className="h-[304px] shrink-0">{timelinePanelEl}</div>
        </main>
      ) : (
        <div className="flex flex-1 min-h-0 flex-col overflow-hidden relative">
          {/* Big Centered 9:16 Preview Stage */}
          <div className="flex-1 min-h-0 p-1.5 pb-0 overflow-hidden">{previewPanelEl}</div>

          {/* Compact Timeline Strip OR Active Bottom Sheet Drawer */}
          {mobileSheet ? (
            <div className="h-[46%] max-h-[420px] min-h-[250px] shrink-0 flex flex-col px-1.5 pt-1.5 pb-1 bg-[#080a0f]">
              <div className="flex items-center justify-between px-2.5 py-1 bg-[#121625] border border-b-0 border-[#262d45] rounded-t-xl">
                <span className="text-[11px] font-semibold text-white capitalize">
                  {mobileSheet === 'style'
                    ? 'Gaya & Motion'
                    : mobileSheet === 'color'
                      ? 'Kurva & HSL Warna'
                      : mobileSheet}
                </span>
                <button
                  onClick={() => setMobileSheet(null)}
                  className="flex items-center gap-1 text-[10.5px] font-medium text-[#9cb0ff] px-2 py-0.5 rounded bg-[#1b223a] cursor-pointer"
                >
                  <X className="w-3 h-3" /> Tutup
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-hidden rounded-b-xl">
                {mobileSheet === 'style' || mobileSheet === 'color'
                  ? inspectorPanelEl
                  : menuPanelEl}
              </div>
            </div>
          ) : (
            <div className="h-[196px] shrink-0 p-1.5 pb-1 overflow-hidden">
              {timelinePanelEl}
            </div>
          )}

          {/* CapCut Mobile Bottom Tab Bar */}
          <nav className="shrink-0 bg-[#0c0f18] border-t border-[#1f2438] grid grid-cols-6 pt-1.5 pb-1.5 rk-safe-bottom z-20">
          {(
            [
              { id: 'footage', label: 'Footage', icon: Film },
              { id: 'teks', label: 'Teks', icon: Type },
              { id: 'visual', label: 'Visual', icon: Layers },
              { id: 'suara', label: 'Suara', icon: Volume2 },
              { id: 'style', label: 'Gaya', icon: Sliders },
              { id: 'color', label: 'Kurva', icon: Palette },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = mobileSheet === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleMobileTabClick(item.id)}
                className={`flex flex-col items-center justify-center gap-1 py-1 text-[9.5px] font-medium transition cursor-pointer ${
                  active ? 'text-[#8ea4ff]' : 'text-[#8590b0]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
      )}

      <ExportModal open={exportOpen} onClose={() => setExportOpen(false)} project={project} />
      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      <DemoInfoModal
        open={demoModal.open}
        reason={demoModal.reason}
        onClose={() => setDemoModal((d) => ({ ...d, open: false }))}
        onTryOwnVideo={() => hiddenFileRef.current?.click()}
      />
      <BrandKitModal
        open={brandKitsOpen}
        onClose={() => setBrandKitsOpen(false)}
        kits={allBrandKits}
        activeKitId={activeBrandKitId}
        onApplyKit={handleApplyBrandKit}
        onSaveCurrentAsKit={handleSaveCurrentAsKit}
        onDeleteKit={handleDeleteBrandKit}
      />
      <AutoDirectorModal
        open={autoDirectorOpen}
        onClose={() => setAutoDirectorOpen(false)}
        suggestions={directorResult.suggestions}
        suggestedKeyframes={directorResult.suggestedKeyframes}
        onApply={handleApplyAutoDirector}
      />
      <ProjectsModal
        open={projectsOpen}
        onClose={() => setProjectsOpen(false)}
        projects={savedProjects}
        activeProjectId={project.id}
        onOpenProject={handleOpenProjectById}
        onNewProject={() => {
          setProject(createInitialProject());
          setHistoryPast([]);
          setHistoryFuture([]);
          setCurrentTime(0);
          setIsPlaying(false);
          showNotice('Proyek baru dibuat.', 'info');
        }}
        onDuplicateCurrent={async () => {
          const dup: RupaKataProject = {
            ...project,
            id: `rk_${uuidv4().slice(0, 8)}`,
            title: `${project.title} (Salinan)`,
            updatedAt: new Date().toISOString(),
          };
          setProject(dup);
          await saveProjectApi(dup).catch(() => {});
          listProjectsApi().then(setSavedProjects).catch(() => {});
          showNotice('Proyek diduplikasi.', 'ok');
        }}
        onDeleteProject={async (id) => {
          await deleteProjectApi(id).catch(() => {});
          listProjectsApi().then(setSavedProjects).catch(() => {});
          showNotice('Proyek dihapus.', 'info');
        }}
      />
    </div>
  );
}

export default App;
