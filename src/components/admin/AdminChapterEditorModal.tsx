import React, { useState, useEffect, useRef } from 'react';
import { 
  X, 
  Upload, 
  Trash2, 
  MoveUp, 
  MoveDown, 
  Music, 
  Volume2, 
  Play, 
  Pause, 
  Sparkles, 
  Coins, 
  Save, 
  Layers, 
  FileCheck, 
  Radio, 
  CheckCircle2,
  Image as ImageIcon,
  Loader2,
  BookOpen,
  Bold,
  Italic,
  Heading2,
  Quote,
  Minus,
  Eye,
  Edit3,
  FileUp,
  AlertCircle,
  Clock,
  RotateCcw,
  Link2
} from 'lucide-react';
import { Chapter, Series, AmbientAudioConfig, AmbientAudioPreset } from '../../types';
import { useData } from '../../context/DataContext';
import { ambientAudio } from '../../lib/ambientAudioEngine';
import { compressImageToWebP, uploadToLWS, formatBytes } from '../../services/lwsUploadService';
import { normalizeImageUrl } from '../../utils/imageUtils';
import { isRomanWork, isMangaWork, countNovelWords, estimateNovelReadMinutes, extractNovelImageUrls } from '../../utils/seriesFormat';
import { NovelContentRenderer } from '../landing/NovelContentRenderer';
import {
  clearChapterDraft,
  formatDraftTime,
  loadChapterDraft,
  saveChapterDraft
} from '../../utils/draftStorage';

interface AdminChapterEditorModalProps {
  series: Series;
  chapter: Chapter | null;
  onClose: () => void;
  onSave: (chapterData: Partial<Chapter>) => void;
}

const PRESET_OPTIONS: { id: AmbientAudioPreset; name: string; desc: string; icon: string; bg: string }[] = [
  { id: 'epic_action', name: 'Action Épique', desc: 'Percussions guerrières, cuivres ambrés et montées d\'adrénaline', icon: '⚔️', bg: 'from-red-950/40 to-amber-950/40 border-red-500/30' },
  { id: 'cyberpunk_urban', name: 'Cyberpunk Futuriste', desc: 'Basses synthwave, nappes néon et atmosphère high-tech', icon: '⚡', bg: 'from-cyan-950/40 to-blue-950/40 border-cyan-500/30' },
  { id: 'traditional_fantasy', name: 'Afro-Fantasy Ancestrale', desc: 'Kora envoûtante, balafon céleste et chants des ancêtres', icon: '🏺', bg: 'from-amber-950/40 to-orange-950/40 border-amber-500/30' },
  { id: 'mystery_suspense', name: 'Mystère & Ténèbres', desc: 'Nappes spectrales, grondements profonds et tension psychologique', icon: '🔮', bg: 'from-purple-950/40 to-indigo-950/40 border-purple-500/30' },
  { id: 'romance_soft', name: 'Romance & Émotion', desc: 'Mélodies douces, piano chaud et atmosphère poétique', icon: '🌸', bg: 'from-pink-950/40 to-rose-950/40 border-pink-500/30' },
  { id: 'none', name: 'Aucune Musique (Silencieux)', desc: 'Lecture standard sans ambiance sonore', icon: '🔇', bg: 'from-slate-950 to-slate-900 border-slate-800' }
];

export const AdminChapterEditorModal: React.FC<AdminChapterEditorModalProps> = ({
  series,
  chapter,
  onClose,
  onSave
}) => {
  const { addLwsFile } = useData();

  const isNovelWork = isRomanWork(series) || Boolean(chapter?.novelContent && chapter.novelContent.trim().length > 0 && (!chapter?.pages || chapter.pages.length === 0));
  const isManga = !isNovelWork && isMangaWork(series);

  const savedDraft = React.useMemo(
    () => loadChapterDraft(series.id, chapter?.id || null),
    [series.id, chapter?.id]
  );

  // Active tab inside modal
  const [activeTab, setActiveTab] = useState<'pages' | 'audio' | 'monetization'>('pages');

  // Form State
  const [chapterNumber, setChapterNumber] = useState<number>(savedDraft?.chapterNumber || chapter?.chapterNumber || (series.chapters ? series.chapters.length + 1 : 1));
  const [title, setTitle] = useState<string>(savedDraft?.title ?? chapter?.title ?? '');
  const [summary, setSummary] = useState<string>(savedDraft?.summary ?? chapter?.summary ?? '');
  const [isFree, setIsFree] = useState<boolean>(savedDraft ? savedDraft.isFree : (chapter ? chapter.isFree : true));
  const [coinsRequired, setCoinsRequired] = useState<number>(savedDraft?.coinsRequired ?? (chapter?.coinsRequired !== undefined ? chapter.coinsRequired : 15));
  const [readTimeMinutes, setReadTimeMinutes] = useState<number>(savedDraft?.readTimeMinutes || chapter?.readTimeMinutes || (isNovelWork ? 4 : 6));
  const [readTimeManuallyEdited, setReadTimeManuallyEdited] = useState<boolean>(Boolean(savedDraft?.readTimeMinutes || chapter?.readTimeMinutes));

  // Novel Text State
  const [novelContent, setNovelContent] = useState<string>(savedDraft?.novelContent ?? chapter?.novelContent ?? '');
  const [isPreviewingNovel, setIsPreviewingNovel] = useState<boolean>(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isUploadingNovelImage, setIsUploadingNovelImage] = useState<boolean>(false);
  const [novelImageProgress, setNovelImageProgress] = useState<string | null>(null);
  const [novelImageError, setNovelImageError] = useState<string | null>(null);
  const [showNovelImageUrlBar, setShowNovelImageUrlBar] = useState<boolean>(false);
  const [novelImageUrlInput, setNovelImageUrlInput] = useState<string>('');
  const [novelImageCaptionInput, setNovelImageCaptionInput] = useState<string>('');
  const [restoredDraftAt, setRestoredDraftAt] = useState<string | null>(savedDraft?.updatedAt || null);
  const [lastDraftSavedAt, setLastDraftSavedAt] = useState<string | null>(savedDraft?.updatedAt || null);
  const novelTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const isSubmittingRef = useRef<boolean>(false);

  // Pages State
  const [pages, setPages] = useState<string[]>(savedDraft?.pages ?? chapter?.pages ?? []);
  const [thumbnailUrl, setThumbnailUrl] = useState<string>(
    savedDraft?.thumbnailUrl ?? chapter?.thumbnailUrl ?? (chapter as any)?.thumbnail ?? ''
  );
  const [isUploadingThumbnail, setIsUploadingThumbnail] = useState<boolean>(false);
  const [thumbnailUploadError, setThumbnailUploadError] = useState<string | null>(null);
  const [brokenImageUrls, setBrokenImageUrls] = useState<Record<string, boolean>>({});

  const markImageBroken = (url: string) => {
    if (!url) return;
    setBrokenImageUrls(prev => (prev[url] ? prev : { ...prev, [url]: true }));
  };

  const clearImageBroken = (url: string) => {
    if (!url) return;
    setBrokenImageUrls(prev => {
      if (!prev[url]) return prev;
      const next = { ...prev };
      delete next[url];
      return next;
    });
  };

  const [isCompressing, setIsCompressing] = useState<boolean>(false);
  const [uploadProgress, setUploadProgress] = useState<{ percent: number; text: string } | null>(null);
  const [optimizationStats, setOptimizationStats] = useState<{ originalTotal: number; compressedTotal: number }>({
    originalTotal: 0,
    compressedTotal: 0
  });

  const novelWordCount = countNovelWords(novelContent);
  const estimatedNovelMinutes = estimateNovelReadMinutes(novelWordCount);
  const novelImageUrls = React.useMemo(() => extractNovelImageUrls(novelContent), [novelContent]);

  useEffect(() => {
    if (isNovelWork && !readTimeManuallyEdited && novelWordCount > 0) {
      setReadTimeMinutes(estimatedNovelMinutes);
    }
  }, [isNovelWork, readTimeManuallyEdited, novelWordCount, estimatedNovelMinutes]);

  // Audio State
  const defaultAudio: AmbientAudioConfig = {
    enabled: true,
    preset: 'epic_action',
    volume: 0.7,
    loop: true,
    autoPlayOnScroll: true
  };
  const [audioConfig, setAudioConfig] = useState<AmbientAudioConfig>(savedDraft?.audioConfig || chapter?.audioConfig || defaultAudio);
  const [isPlayingAudio, setIsPlayingAudio] = useState<boolean>(false);
  const [customAudioUrl, setCustomAudioUrl] = useState<string>(savedDraft?.customAudioUrl ?? audioConfig.customAudioUrl ?? '');

  // Visualizer Canvas Ref
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animationFrameRef = useRef<number | null>(null);

  const chapterDraftRef = useRef({
    chapterNumber,
    title,
    summary,
    isFree,
    coinsRequired,
    readTimeMinutes,
    novelContent,
    pages,
    thumbnailUrl,
    audioConfig,
    customAudioUrl
  });
  chapterDraftRef.current = {
    chapterNumber,
    title,
    summary,
    isFree,
    coinsRequired,
    readTimeMinutes,
    novelContent,
    pages,
    thumbnailUrl,
    audioConfig,
    customAudioUrl
  };

  const hasMeaningfulChapterChanges = React.useCallback(
    (snap: typeof chapterDraftRef.current): boolean => {
      if (!chapter) {
        return (
          snap.title.trim().length > 0 ||
          snap.summary.trim().length > 0 ||
          snap.novelContent.trim().length > 0 ||
          snap.pages.length > 0 ||
          snap.thumbnailUrl.trim().length > 0
        );
      }
      return (
        snap.title !== (chapter.title || '') ||
        snap.summary !== (chapter.summary || '') ||
        snap.novelContent !== (chapter.novelContent || '') ||
        JSON.stringify(snap.pages) !== JSON.stringify(chapter.pages || []) ||
        snap.thumbnailUrl !== (chapter.thumbnailUrl || (chapter as any)?.thumbnail || '')
      );
    },
    [chapter]
  );

  // Auto-save chapter draft
  useEffect(() => {
    if (isSubmittingRef.current) return;
    const snap = chapterDraftRef.current;
    if (!hasMeaningfulChapterChanges(snap)) return;
    const timer = setTimeout(() => {
      if (isSubmittingRef.current) return;
      const saved = saveChapterDraft(series.id, chapter?.id || null, snap);
      if (saved) setLastDraftSavedAt(saved.updatedAt);
    }, 250);
    return () => clearTimeout(timer);
  }, [
    series.id,
    chapter?.id,
    hasMeaningfulChapterChanges,
    chapterNumber,
    title,
    summary,
    isFree,
    coinsRequired,
    readTimeMinutes,
    novelContent,
    pages,
    thumbnailUrl,
    audioConfig,
    customAudioUrl
  ]);

  // Warn before accidental browser close and flush draft synchronously
  useEffect(() => {
    const flushChapterDraft = () => {
      if (isSubmittingRef.current) return;
      const snap = chapterDraftRef.current;
      if (hasMeaningfulChapterChanges(snap)) {
        saveChapterDraft(series.id, chapter?.id || null, snap);
      }
    };

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isSubmittingRef.current) return;
      const snap = chapterDraftRef.current;
      if (hasMeaningfulChapterChanges(snap)) {
        saveChapterDraft(series.id, chapter?.id || null, snap);
        e.preventDefault();
        e.returnValue = '';
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('pagehide', flushChapterDraft);
    return () => {
      flushChapterDraft();
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('pagehide', flushChapterDraft);
    };
  }, [series.id, chapter?.id, hasMeaningfulChapterChanges]);

  const handleDiscardChapterDraft = () => {
    clearChapterDraft(series.id, chapter?.id || null);
    setRestoredDraftAt(null);
    setLastDraftSavedAt(null);
    setChapterNumber(chapter?.chapterNumber || (series.chapters ? series.chapters.length + 1 : 1));
    setTitle(chapter?.title || '');
    setSummary(chapter?.summary || '');
    setIsFree(chapter ? chapter.isFree : true);
    setCoinsRequired(chapter?.coinsRequired !== undefined ? chapter.coinsRequired : 15);
    setReadTimeMinutes(chapter?.readTimeMinutes || (isNovelWork ? 4 : 6));
    setNovelContent(chapter?.novelContent || '');
    setPages(chapter?.pages || []);
    setThumbnailUrl(chapter?.thumbnailUrl || (chapter as any)?.thumbnail || '');
    setAudioConfig(chapter?.audioConfig || defaultAudio);
    setCustomAudioUrl(chapter?.audioConfig?.customAudioUrl || '');
  };

  // Auto-cleanup audio on unmount
  useEffect(() => {
    return () => {
      ambientAudio.stop();
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, []);

  // Real-time canvas audio visualization
  useEffect(() => {
    if (!isPlayingAudio) {
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const render = () => {
      const freqData = ambientAudio.getWaveformData();
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const barWidth = (canvas.width / freqData.length) * 2.2;
      let x = 0;

      for (let i = 0; i < freqData.length; i++) {
        const barHeight = (freqData[i] / 255) * canvas.height * 0.9;

        // Gradient from amber-500 to orange-600
        const gradient = ctx.createLinearGradient(0, canvas.height, 0, canvas.height - barHeight);
        gradient.addColorStop(0, '#f59e0b');
        gradient.addColorStop(1, '#ea580c');

        ctx.fillStyle = gradient;
        ctx.fillRect(x, canvas.height - barHeight, barWidth - 1, barHeight);

        x += barWidth;
        if (x > canvas.width) break;
      }

      animationFrameRef.current = requestAnimationFrame(render);
    };

    render();

    return () => {
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
    };
  }, [isPlayingAudio]);

  // Handle Bulk Image Upload with WebP Optimizer
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setIsCompressing(true);
    setValidationError(null);
    let newOriginalTotal = optimizationStats.originalTotal;
    let newCompressedTotal = optimizationStats.compressedTotal;
    let addedCount = 0;

    const fileList: File[] = Array.from(files);

    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i];
      const stepPercent = Math.round(((i + 1) / fileList.length) * 100);
      setUploadProgress({
        percent: stepPercent,
        text: `Optimisation WebP & Upload page ${i + 1}/${fileList.length} (${file.name})...`
      });

      try {
        // Compress to WebP
        const compression = await compressImageToWebP(file, 1400, 0.88);
        newOriginalTotal += compression.originalSize;
        newCompressedTotal += compression.compressedSize;

        // Upload (auto-verifies returned URL loads; otherwise falls back to bounded local data URL)
        const uploadRes = await uploadToLWS(
          compression.file,
          `ch${chapterNumber}_p${pages.length + addedCount + 1}_${Date.now()}.webp`,
          'chapters',
          { workId: series.id, chapterNumber }
        );

        const resolvedUrl = uploadRes.url || compression.dataUrl;
        if (resolvedUrl) {
          clearImageBroken(resolvedUrl);
          addedCount += 1;
          setPages(prev => [...prev, resolvedUrl]);
        }
        if (uploadRes.fileInfo) {
          addLwsFile(uploadRes.fileInfo);
        }
      } catch (err) {
        console.error('Error processing page:', err);
        setValidationError(`Impossible d'importer la page « ${file.name} ».`);
      }
    }

    setOptimizationStats({
      originalTotal: newOriginalTotal,
      compressedTotal: newCompressedTotal
    });
    setIsCompressing(false);
    setUploadProgress(null);
    e.target.value = '';
  };

  // Reorder and delete pages
  const movePage = (index: number, direction: 'up' | 'down') => {
    const newPages = [...pages];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= newPages.length) return;

    const temp = newPages[index];
    newPages[index] = newPages[targetIndex];
    newPages[targetIndex] = temp;
    setPages(newPages);
  };

  const removePage = (index: number) => {
    setPages(pages.filter((_, i) => i !== index));
  };

  // Audio Playback Test
  const handleToggleAudioPlay = () => {
    if (isPlayingAudio) {
      ambientAudio.stop();
      setIsPlayingAudio(false);
    } else {
      if (customAudioUrl.trim()) {
        ambientAudio.playCustomUrl(customAudioUrl.trim(), audioConfig.volume, audioConfig.loop);
      } else {
        ambientAudio.playPreset(audioConfig.preset, audioConfig.volume, audioConfig.loop);
      }
      setIsPlayingAudio(true);
    }
  };

  const handlePresetSelect = (preset: AmbientAudioPreset) => {
    const updated: AmbientAudioConfig = { ...audioConfig, preset, enabled: preset !== 'none' };
    setAudioConfig(updated);
    if (isPlayingAudio) {
      if (customAudioUrl.trim()) {
        ambientAudio.playCustomUrl(customAudioUrl.trim(), updated.volume, updated.loop);
      } else {
        ambientAudio.playPreset(preset, updated.volume, updated.loop);
      }
    }
  };

  // Thumbnail Handlers
  const handleThumbnailUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploadingThumbnail(true);
    setThumbnailUploadError(null);

    try {
      const compressed = await compressImageToWebP(file, 640, 0.88);
      setThumbnailUrl(compressed.dataUrl);
      const fileName = `thumb_ch${chapterNumber}_${Date.now()}.webp`;
      const res = await uploadToLWS(compressed.file, fileName, 'chapters', {
        workId: series.id,
        chapterNumber
      });

      const finalUrl = res.url || compressed.dataUrl;
      if (finalUrl) {
        clearImageBroken(finalUrl);
        setThumbnailUrl(finalUrl);
        if (res.fileInfo) addLwsFile(res.fileInfo);
      } else {
        setThumbnailUploadError("Échec du téléversement de la miniature.");
      }
    } catch (err) {
      console.error('Erreur téléversement miniature:', err);
      setThumbnailUploadError("Erreur lors de la compression ou du téléversement.");
    } finally {
      setIsUploadingThumbnail(false);
      e.target.value = '';
    }
  };

  const handleUseFirstPageAsThumbnail = () => {
    if (pages.length > 0) {
      setThumbnailUrl(pages[0]);
    }
  };

  const applyNovelFormatting = (type: 'bold' | 'italic' | 'heading' | 'quote' | 'divider') => {
    const textarea = novelTextareaRef.current;
    const current = novelContent;
    if (!textarea) {
      const fallbackInsert =
        type === 'bold'
          ? '**texte en gras**'
          : type === 'italic'
          ? '*texte en italique*'
          : type === 'heading'
          ? '\n\n## Titre de scène\n\n'
          : type === 'quote'
          ? '\n\n> Citation\n\n'
          : '\n\n---\n\n';
      setNovelContent(current + fallbackInsert);
      return;
    }

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selected = current.slice(start, end);

    let replacement = '';
    let cursorOffset = 0;

    if (type === 'bold') {
      const inner = selected || 'texte en gras';
      replacement = `**${inner}**`;
      cursorOffset = selected ? replacement.length : 2;
    } else if (type === 'italic') {
      const inner = selected || 'texte en italique';
      replacement = `*${inner}*`;
      cursorOffset = selected ? replacement.length : 1;
    } else if (type === 'heading') {
      const inner = selected || 'Titre de scène';
      const prefix = start > 0 && current[start - 1] !== '\n' ? '\n\n' : '';
      replacement = `${prefix}## ${inner}\n\n`;
      cursorOffset = replacement.length;
    } else if (type === 'quote') {
      const inner = selected || 'Citation ou pensée du personnage';
      const quoted = inner
        .split('\n')
        .map((line) => `> ${line}`)
        .join('\n');
      const prefix = start > 0 && current[start - 1] !== '\n' ? '\n\n' : '';
      replacement = `${prefix}${quoted}\n\n`;
      cursorOffset = replacement.length;
    } else {
      const prefix = start > 0 && current[start - 1] !== '\n' ? '\n\n' : '';
      replacement = `${prefix}---\n\n`;
      cursorOffset = replacement.length;
    }

    const updated = current.slice(0, start) + replacement + current.slice(end);
    setNovelContent(updated);
    setValidationError(null);
    requestAnimationFrame(() => {
      textarea.focus();
      const pos = start + cursorOffset;
      textarea.setSelectionRange(pos, pos);
    });
  };

  const insertMarkdownAtNovelCursor = (snippet: string) => {
    const textarea = novelTextareaRef.current;
    if (!textarea) {
      setNovelContent((prev) => {
        const trimmed = prev.trimEnd();
        return trimmed ? `${trimmed}\n\n${snippet.trim()}\n\n` : `${snippet.trim()}\n\n`;
      });
      setValidationError(null);
      return;
    }

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    setNovelContent((prev) => {
      const before = prev.slice(0, start);
      const after = prev.slice(end);
      const needsLeadingGap = before.length > 0 && !before.endsWith('\n\n')
        ? (before.endsWith('\n') ? '\n' : '\n\n')
        : '';
      const needsTrailingGap = after.length > 0 && !after.startsWith('\n\n')
        ? (after.startsWith('\n') ? '\n' : '\n\n')
        : (after.length === 0 ? '\n\n' : '');
      const inserted = `${needsLeadingGap}${snippet.trim()}${needsTrailingGap}`;
      const nextValue = before + inserted + after;
      const nextCursorPos = before.length + inserted.length;
      requestAnimationFrame(() => {
        textarea.focus();
        textarea.setSelectionRange(nextCursorPos, nextCursorPos);
      });
      return nextValue;
    });
    setValidationError(null);
  };

  const handleNovelImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setIsUploadingNovelImage(true);
    setNovelImageError(null);
    const fileList: File[] = Array.from(files);
    const markdownSnippets: string[] = [];

    try {
      for (let i = 0; i < fileList.length; i++) {
        const file = fileList[i];
        setNovelImageProgress(`Optimisation & envoi de l'illustration ${i + 1}/${fileList.length}...`);
        const compression = await compressImageToWebP(file, 1400, 0.88);
        const safeBaseName = file.name.replace(/\.[^.]+$/, '').replace(/[^\w\- ]+/g, '').trim() || 'Illustration';
        const uploadRes = await uploadToLWS(
          compression.file,
          `novel_ch${chapterNumber}_img${i + 1}_${Date.now()}.webp`,
          'chapters',
          { workId: series.id, chapterNumber }
        );
        const finalUrl = uploadRes.url || compression.dataUrl;
        if (finalUrl) {
          clearImageBroken(finalUrl);
          if (uploadRes.fileInfo) addLwsFile(uploadRes.fileInfo);
          markdownSnippets.push(`![${safeBaseName}](${finalUrl})`);
        }
      }

      if (markdownSnippets.length > 0) {
        insertMarkdownAtNovelCursor(markdownSnippets.join('\n\n'));
      }
    } catch (err) {
      console.error('Erreur upload image chapitre roman:', err);
      setNovelImageError("Impossible d'importer une ou plusieurs images.");
    } finally {
      setIsUploadingNovelImage(false);
      setNovelImageProgress(null);
      e.target.value = '';
    }
  };

  const handleInsertNovelImageUrl = () => {
    const cleanUrl = novelImageUrlInput.trim();
    if (
      !cleanUrl ||
      !(
        cleanUrl.startsWith('https://') ||
        cleanUrl.startsWith('http://') ||
        cleanUrl.startsWith('/') ||
        cleanUrl.startsWith('data:image/')
      )
    ) {
      setNovelImageError('Veuillez saisir une URL d’image valide (https://... ou /...).');
      return;
    }

    const cleanCaption = novelImageCaptionInput.trim().replace(/[\[\]\n\r]/g, ' ') || 'Illustration';
    insertMarkdownAtNovelCursor(`![${cleanCaption}](${cleanUrl})`);
    setNovelImageUrlInput('');
    setNovelImageCaptionInput('');
    setShowNovelImageUrlBar(false);
    setNovelImageError(null);
  };

  const handleRemoveNovelImage = (urlToRemove: string) => {
    const escaped = urlToRemove.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`\\n*!\\[[^\\]]*\\]\\(${escaped}\\)\\n*`, 'g');
    setNovelContent((prev) => prev.replace(regex, '\n\n').replace(/^\n+|\n+$/g, ''));
  };

  const handleImportNovelTextFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      if (text.trim()) {
        setNovelContent(text.trim());
        setValidationError(null);
        setIsPreviewingNovel(false);
      }
    };
    reader.readAsText(file, 'UTF-8');
    e.target.value = '';
  };

  // Submit
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    if (isNovelWork) {
      if (!novelContent.trim()) {
        setValidationError('Veuillez saisir ou importer le texte de ce chapitre de roman.');
        setActiveTab('pages');
        return;
      }
    } else if (pages.length === 0) {
      setValidationError('Veuillez ajouter au moins une planche (page) pour ce chapitre.');
      setActiveTab('pages');
      return;
    }

    const finalAudio: AmbientAudioConfig = {
      ...audioConfig,
      customAudioUrl: customAudioUrl.trim() || undefined
    };

    const cleanThumbnail = thumbnailUrl.trim() || (!isNovelWork && pages.length > 0 ? pages[0] : undefined);

    isSubmittingRef.current = true;
    clearChapterDraft(series.id, chapter?.id || null);

    onSave({
      chapterNumber: Number(chapterNumber),
      title: title.trim() || `Chapitre ${chapterNumber}`,
      summary: summary.trim(),
      isFree,
      coinsRequired: isFree ? 0 : Number(coinsRequired),
      readTimeMinutes: Number(readTimeMinutes),
      pages: isNovelWork ? [] : pages,
      novelContent: isNovelWork ? novelContent.trim() : undefined,
      wordCount: isNovelWork ? countNovelWords(novelContent) : undefined,
      thumbnailUrl: cleanThumbnail,
      thumbnail: cleanThumbnail,
      audioConfig: finalAudio
    });

    ambientAudio.stop();
  };

  const savingsPercent = optimizationStats.originalTotal > 0 
    ? Math.round((1 - optimizationStats.compressedTotal / optimizationStats.originalTotal) * 100)
    : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/85 backdrop-blur-md overflow-y-auto">
      <div className="bg-slate-900 border border-amber-500/30 rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col shadow-2xl shadow-amber-950/40 my-auto overflow-hidden animate-in fade-in zoom-in duration-200">
        
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/70">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-gradient-to-br from-amber-500/20 to-orange-600/20 border border-amber-500/40 text-amber-400">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded text-xs font-bold uppercase tracking-wider bg-amber-500/20 text-amber-400 border border-amber-500/30">
                  {series.title}
                </span>
                <span className="text-slate-400 text-xs font-medium">
                  {isNovelWork
                    ? 'Éditeur de Chapitre (Roman)'
                    : isManga
                    ? 'Éditeur de Chapitre (Manga)'
                    : 'Éditeur de Chapitre (Webtoon)'}
                </span>
              </div>
              <h2 className="text-lg font-bold text-white tracking-tight">
                {chapter ? `Édition : Chapitre ${chapter.chapterNumber} - ${chapter.title}` : `Nouveau Chapitre #${chapterNumber}`}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleSubmit}
              className="px-4 py-2 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-slate-950 font-bold rounded-xl shadow-lg shadow-amber-500/20 flex items-center gap-2 text-sm transition-all active:scale-95"
            >
              <Save className="w-4 h-4" />
              <span>Enregistrer le Chapitre</span>
            </button>
            <button
              onClick={() => {
                ambientAudio.stop();
                onClose();
              }}
              className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="px-6 border-b border-slate-800 bg-slate-950/40 flex gap-2">
          <button
            onClick={() => setActiveTab('pages')}
            className={`py-3 px-4 font-semibold text-sm border-b-2 flex items-center gap-2 transition-all ${
              activeTab === 'pages'
                ? 'border-amber-500 text-amber-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {isNovelWork ? <BookOpen className="w-4 h-4" /> : <Layers className="w-4 h-4" />}
            <span>
              {isNovelWork
                ? `Texte du Chapitre (${novelWordCount.toLocaleString()} mots)`
                : isManga
                ? `Pages Manga (${pages.length})`
                : `Planches & Pages Webtoon (${pages.length})`}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('audio')}
            className={`py-3 px-4 font-semibold text-sm border-b-2 flex items-center gap-2 transition-all ${
              activeTab === 'audio'
                ? 'border-amber-500 text-amber-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Music className="w-4 h-4" />
            <span>Bande-Son & OST Immersive</span>
            {audioConfig.enabled && audioConfig.preset !== 'none' && (
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
            )}
          </button>

          <button
            onClick={() => setActiveTab('monetization')}
            className={`py-3 px-4 font-semibold text-sm border-b-2 flex items-center gap-2 transition-all ${
              activeTab === 'monetization'
                ? 'border-amber-500 text-amber-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Coins className="w-4 h-4" />
            <span>Tarification & Détails</span>
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {restoredDraftAt && (
            <div className="p-3.5 rounded-xl bg-amber-500/15 text-amber-200 text-xs flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  Brouillon du chapitre restauré automatiquement (<strong>{formatDraftTime(restoredDraftAt)}</strong>).
                </span>
              </div>
              <button
                type="button"
                onClick={handleDiscardChapterDraft}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200 text-[11px] font-bold cursor-pointer"
              >
                <RotateCcw className="w-3 h-3 text-amber-400" />
                <span>Repartir à zéro</span>
              </button>
            </div>
          )}

          {validationError && (
            <div className="p-3.5 rounded-xl bg-rose-950/70 text-rose-200 text-xs font-semibold flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{validationError}</span>
            </div>
          )}

          {/* TAB 1: PAGES & PLANCHES OR NOVEL TEXT */}
          {activeTab === 'pages' && (
            <div className="space-y-6">
              {/* Basic Meta Grid */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">Numéro de Chapitre</label>
                  <input
                    type="number"
                    value={chapterNumber}
                    onChange={(e) => setChapterNumber(Math.max(1, parseInt(e.target.value) || 1))}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-white font-medium focus:border-amber-500 focus:outline-none"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-400 mb-1">Titre du Chapitre</label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ex: L'Éveil de la Flamme Sacrée"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-white font-medium focus:border-amber-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Chapter Thumbnail Section */}
              <div className="p-4 rounded-2xl bg-slate-950/70 border border-amber-500/30 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start sm:items-center gap-3.5">
                  <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-slate-900 border border-slate-700 overflow-hidden shrink-0 flex items-center justify-center relative group">
                    {thumbnailUrl ? (() => {
                      const displaySrc = normalizeImageUrl(thumbnailUrl);
                      const isBroken = !displaySrc || Boolean(brokenImageUrls[displaySrc]);
                      return isBroken ? (
                        <div className="flex flex-col items-center justify-center text-rose-400 text-[9px] text-center p-1">
                          <ImageIcon className="w-5 h-5 mb-0.5" />
                          <span>Indispo</span>
                        </div>
                      ) : (
                        <img
                          src={displaySrc}
                          alt="Miniature chapitre"
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                          onLoad={() => clearImageBroken(displaySrc)}
                          onError={() => markImageBroken(displaySrc)}
                        />
                      );
                    })() : (
                      <div className="flex flex-col items-center justify-center text-slate-500 text-[10px] text-center p-1">
                        <ImageIcon className="w-6 h-6 text-slate-600 mb-1" />
                        <span>Aucune</span>
                      </div>
                    )}
                    {isUploadingThumbnail && (
                      <div className="absolute inset-0 bg-slate-950/80 flex items-center justify-center text-amber-400">
                        <Loader2 className="w-5 h-5 animate-spin" />
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-white">Miniature du Chapitre</span>
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 font-medium">
                        Recommandé
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5 max-w-md">
                      {isNovelWork
                        ? 'Optionnelle : affichée dans la liste des chapitres (sinon la couverture du roman est utilisée).'
                        : 'Affichée dans la liste des chapitres de la page œuvre (format ~106x102px). Si non définie, la 1ère planche sera utilisée.'}
                    </p>
                    {thumbnailUploadError && (
                      <p className="text-xs text-red-400 mt-1">{thumbnailUploadError}</p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <label className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-slate-950 font-bold text-xs shadow-md shadow-amber-500/20 cursor-pointer transition-all active:scale-95">
                    {isUploadingThumbnail ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Upload className="w-4 h-4" />
                    )}
                    <span>{isUploadingThumbnail ? 'Téléversement...' : 'Ajouter la miniature du chapitre'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      disabled={isUploadingThumbnail}
                      onChange={handleThumbnailUpload}
                      className="hidden"
                    />
                  </label>

                  {!isNovelWork && pages.length > 0 && (
                    <button
                      type="button"
                      onClick={handleUseFirstPageAsThumbnail}
                      className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white text-xs font-semibold border border-slate-700 transition-colors"
                      title="Copier la page 1 comme miniature"
                    >
                      Utiliser 1ère planche
                    </button>
                  )}

                  {thumbnailUrl && (
                    <button
                      type="button"
                      onClick={() => setThumbnailUrl('')}
                      className="p-2 rounded-xl text-red-400 hover:text-red-300 hover:bg-red-950/40 border border-red-500/20 transition-colors"
                      title="Retirer la miniature"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {isNovelWork ? (
                /* NOVEL PROSE EDITOR */
                <div className="space-y-4">
                  {/* Editor Header & Controls */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-950">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => applyNovelFormatting('bold')}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                        title="Mettre en gras (**texte**)"
                      >
                        <Bold className="w-3.5 h-3.5 text-amber-400" />
                        <span>Gras</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => applyNovelFormatting('italic')}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                        title="Mettre en italique (*texte*)"
                      >
                        <Italic className="w-3.5 h-3.5 text-amber-400" />
                        <span>Italique</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => applyNovelFormatting('heading')}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                        title="Insérer un titre de scène (##)"
                      >
                        <Heading2 className="w-3.5 h-3.5 text-amber-400" />
                        <span>Scène</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => applyNovelFormatting('quote')}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                        title="Insérer une citation (>)"
                      >
                        <Quote className="w-3.5 h-3.5 text-amber-400" />
                        <span>Citation</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => applyNovelFormatting('divider')}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                        title="Insérer un séparateur de scène (---)"
                      >
                        <Minus className="w-3.5 h-3.5 text-amber-400" />
                        <span>Séparateur</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-xs font-bold cursor-pointer transition-colors">
                        {isUploadingNovelImage ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <ImageIcon className="w-3.5 h-3.5" />
                        )}
                        <span>{isUploadingNovelImage ? 'Envoi...' : 'Ajouter image(s)'}</span>
                        <input
                          type="file"
                          multiple
                          accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
                          disabled={isUploadingNovelImage}
                          onChange={handleNovelImageUpload}
                          className="hidden"
                        />
                      </label>

                      <button
                        type="button"
                        onClick={() => {
                          setShowNovelImageUrlBar((prev) => !prev);
                          setNovelImageError(null);
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                          showNovelImageUrlBar
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                        }`}
                        title="Insérer une image depuis une URL à la position du curseur"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        <span>Image URL</span>
                      </button>

                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-bold cursor-pointer transition-colors">
                        <FileUp className="w-3.5 h-3.5" />
                        <span>Importer .txt / .md</span>
                        <input
                          type="file"
                          accept=".txt,.md,text/plain,text/markdown"
                          onChange={handleImportNovelTextFile}
                          className="hidden"
                        />
                      </label>

                      <button
                        type="button"
                        onClick={() => setIsPreviewingNovel((prev) => !prev)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                          isPreviewingNovel
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                        }`}
                      >
                        {isPreviewingNovel ? <Edit3 className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        <span>{isPreviewingNovel ? 'Éditer le texte' : 'Aperçu lecteur'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Upload progress or URL bar for Novel Images */}
                  {(novelImageProgress || novelImageError) && (
                    <div className={`px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                      novelImageError ? 'bg-rose-950/70 text-rose-200' : 'bg-amber-500/15 text-amber-200'
                    }`}>
                      {novelImageError ? (
                        <>
                          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                          <span>{novelImageError}</span>
                        </>
                      ) : (
                        <>
                          <Loader2 className="w-4 h-4 text-amber-400 animate-spin shrink-0" />
                          <span>{novelImageProgress}</span>
                        </>
                      )}
                    </div>
                  )}

                  {showNovelImageUrlBar && (
                    <div className="p-3.5 rounded-2xl bg-slate-950 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                      <input
                        type="url"
                        value={novelImageUrlInput}
                        onChange={(e) => setNovelImageUrlInput(e.target.value)}
                        placeholder="https://... (URL de l'illustration)"
                        className="flex-1 bg-slate-900 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none"
                      />
                      <input
                        type="text"
                        value={novelImageCaptionInput}
                        onChange={(e) => setNovelImageCaptionInput(e.target.value)}
                        placeholder="Légende (optionnel)"
                        className="sm:w-52 bg-slate-900 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleInsertNovelImageUrl}
                        className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer shrink-0"
                      >
                        Insérer dans le texte
                      </button>
                    </div>
                  )}

                  {/* Writing Area or Live Reader Preview */}
                  {isPreviewingNovel ? (
                    <div className="p-6 sm:p-10 rounded-2xl bg-[#0b0c12] min-h-[380px] max-h-[520px] overflow-y-auto">
                      <div className="max-w-4xl mx-auto">
                        <div className="text-center mb-8 pb-6">
                          <h3 className="text-2xl font-black text-white">
                            {title.trim() || `Chapitre ${chapterNumber}`}
                          </h3>
                        </div>
                        {novelContent.trim() ? (
                          <NovelContentRenderer content={novelContent} theme="dark" fontSize="md" fontFamily="serif" />
                        ) : (
                          <p className="text-center text-sm text-slate-500 italic py-12">
                            Aucun texte rédigé pour l'instant.
                          </p>
                        )}
                      </div>
                    </div>
                  ) : (
                    <textarea
                      ref={novelTextareaRef}
                      rows={16}
                      value={novelContent}
                      onChange={(e) => {
                        setNovelContent(e.target.value);
                        if (validationError) setValidationError(null);
                      }}
                      placeholder={`Écrivez ou collez ici le texte complet du chapitre...\n\nAstuces de mise en forme :\n## Titre de scène ou sous-partie\n**texte en gras** et *texte en italique*\n![Légende](https://...) pour insérer une image entre deux paragraphes\n> Citation ou pensée intérieure\n--- pour marquer un changement de scène`}
                      className="w-full min-h-[380px] bg-slate-950 rounded-2xl p-5 sm:p-6 text-slate-100 text-[15px] leading-[1.8] focus:outline-none placeholder-slate-500"
                      style={{ fontFamily: 'Georgia, Cambria, "Times New Roman", Times, serif' }}
                    />
                  )}

                  {/* Integrated Illustrations Strip */}
                  {novelImageUrls.length > 0 && (
                    <div className="p-3.5 rounded-2xl bg-slate-950/80 space-y-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-amber-300 flex items-center gap-1.5">
                          <ImageIcon className="w-3.5 h-3.5" />
                          <span>Illustrations intégrées dans ce chapitre ({novelImageUrls.length})</span>
                        </span>
                        <span className="text-[11px] text-slate-400">
                          Affichées directement au fil du récit
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2.5">
                        {novelImageUrls.map((imgUrl, idx) => {
                          const displaySrc = normalizeImageUrl(imgUrl);
                          const isBroken = !displaySrc || Boolean(brokenImageUrls[displaySrc]);
                          return (
                            <div
                              key={`${imgUrl.slice(0, 48)}-${idx}`}
                              className="relative group w-20 h-20 rounded-xl overflow-hidden bg-slate-900 shrink-0 shadow-md flex items-center justify-center"
                            >
                              {isBroken ? (
                                <div className="flex flex-col items-center justify-center text-rose-400 text-[9px] text-center p-1">
                                  <ImageIcon className="w-5 h-5 mb-0.5" />
                                  <span>Indispo</span>
                                </div>
                              ) : (
                                <img
                                  src={displaySrc}
                                  alt={`Illustration ${idx + 1}`}
                                  className="w-full h-full object-cover"
                                  referrerPolicy="no-referrer"
                                  onLoad={() => clearImageBroken(displaySrc)}
                                  onError={() => markImageBroken(displaySrc)}
                                />
                              )}
                              <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-bold text-amber-300">
                                #{idx + 1}
                              </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveNovelImage(imgUrl)}
                              className="absolute top-1 right-1 p-1 rounded-lg bg-black/80 text-rose-400 hover:text-rose-300 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                              title="Retirer cette illustration du chapitre"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Novel Stats Footer Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-slate-950/80 text-xs text-slate-400">
                    <div className="flex flex-wrap items-center gap-4">
                      <span>
                        <strong className="text-white">{novelWordCount.toLocaleString()}</strong> mots
                      </span>
                      <span>•</span>
                      <span>
                        <strong className="text-white">{novelImageUrls.length}</strong> illustration(s)
                      </span>
                      <span>•</span>
                      <span className="inline-flex items-center gap-1.5 text-amber-300 font-semibold">
                        <Clock className="w-3.5 h-3.5" />
                        <span>Temps estimé : {estimatedNovelMinutes} min</span>
                      </span>
                    </div>

                    {readTimeManuallyEdited && novelWordCount > 0 && readTimeMinutes !== estimatedNovelMinutes && (
                      <button
                        type="button"
                        onClick={() => {
                          setReadTimeMinutes(estimatedNovelMinutes);
                          setReadTimeManuallyEdited(false);
                        }}
                        className="text-[11px] font-bold text-amber-400 hover:text-amber-300 underline cursor-pointer"
                      >
                        Appliquer {estimatedNovelMinutes} min
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  {/* Upload Dropzone */}
                  <div className="border-2 border-dashed border-slate-700 hover:border-amber-500/60 rounded-2xl p-6 text-center bg-slate-950/50 transition-all group">
                    <input
                      type="file"
                      id="chapter-images-input"
                      multiple
                      accept="image/jpeg,image/png,image/webp,image/avif"
                      onChange={handleImageUpload}
                      disabled={isCompressing}
                      className="hidden"
                    />
                    <label
                      htmlFor="chapter-images-input"
                      className="cursor-pointer flex flex-col items-center justify-center gap-3"
                    >
                      <div className="p-4 rounded-2xl bg-amber-500/10 group-hover:bg-amber-500/20 text-amber-400 border border-amber-500/30 transition-all">
                        <Upload className="w-7 h-7" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-white group-hover:text-amber-400 transition-colors">
                          Cliquez pour importer des planches ou glissez-déposez ici
                        </p>
                        <p className="text-xs text-slate-400 mt-1">
                          Support multi-fichiers JPEG, PNG, WebP • Conversion WebP HD automatique (88% qualité, max 1400px) • Cible <code className="text-amber-400">ozibd.net/api/upload.php</code>
                        </p>
                      </div>
                    </label>

                    {/* Progress bar */}
                    {uploadProgress && (
                      <div className="mt-4 pt-4 border-t border-slate-800">
                        <div className="flex justify-between text-xs text-slate-300 font-semibold mb-1">
                          <span>{uploadProgress.text}</span>
                          <span className="text-amber-400 font-bold">{uploadProgress.percent}%</span>
                        </div>
                        <div className="w-full bg-slate-800 rounded-full h-2 overflow-hidden">
                          <div 
                            className="bg-gradient-to-r from-amber-500 to-orange-500 h-full rounded-full transition-all duration-300"
                            style={{ width: `${uploadProgress.percent}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Optimization stats banner */}
                  {optimizationStats.originalTotal > 0 && (
                    <div className="p-3.5 bg-emerald-950/30 border border-emerald-500/40 rounded-xl flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2 text-emerald-400 font-semibold">
                        <FileCheck className="w-4 h-4" />
                        <span>Compression WebP Réussie : Gain de bande passante</span>
                      </div>
                      <div className="text-slate-300">
                        {formatBytes(optimizationStats.originalTotal)} ➔ <strong className="text-emerald-400">{formatBytes(optimizationStats.compressedTotal)}</strong> ({savingsPercent}% d'économie)
                      </div>
                    </div>
                  )}

                  {/* Pages Grid / List with Reordering */}
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="text-sm font-bold text-white flex items-center gap-2">
                        <span>Pages du Chapitre ({pages.length})</span>
                        <span className="text-xs text-slate-400 font-normal">
                          {isManga ? 'Format Manga Page par Page' : 'Format Webtoon Vertical'}
                        </span>
                      </h3>
                      {pages.length > 0 && (
                        <button
                          onClick={() => setPages([])}
                          className="text-xs text-red-400 hover:text-red-300 hover:underline flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Tout effacer</span>
                        </button>
                      )}
                    </div>

                    {pages.some((url) => {
                      const norm = normalizeImageUrl(url);
                      return !norm || Boolean(brokenImageUrls[norm]);
                    }) && (
                      <div className="mb-3 p-3 rounded-xl bg-rose-950/40 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2.5">
                        <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                        <p className="leading-relaxed">
                          Certaines pages enregistrées pointent vers une URL distante actuellement inaccessible (par exemple un dossier <code className="text-rose-300">/uploads/</code> renvoyant une erreur serveur 500 sur <code className="text-rose-300">ozibd.net</code>). Redéployez la mise à jour sur LWS pour réparer automatiquement ces liens, ou supprimez et réimportez les pages ci-dessous.
                        </p>
                      </div>
                    )}

                    {pages.length === 0 ? (
                      <div className="py-12 text-center rounded-xl bg-slate-950/40 border border-slate-800 text-slate-500 text-sm">
                        Aucune page importée pour l'instant. Utilisez la zone d'upload ci-dessus.
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                        {pages.map((url, idx) => {
                          const displaySrc = normalizeImageUrl(url);
                          const isBroken = !displaySrc || Boolean(brokenImageUrls[displaySrc]);
                          return (
                          <div
                            key={`${idx}-${url.slice(0, 32)}`}
                            className="group relative bg-slate-950 border border-slate-800 hover:border-amber-500/60 rounded-xl overflow-hidden shadow-lg transition-all"
                          >
                            <div className="aspect-[3/4] bg-slate-900 overflow-hidden relative flex items-center justify-center">
                              {isBroken ? (
                                <div className="flex flex-col items-center justify-center gap-1.5 p-2 text-center text-rose-400">
                                  <ImageIcon className="w-6 h-6" />
                                  <span className="text-[10px] font-semibold leading-tight">
                                    Aperçu indisponible
                                  </span>
                                </div>
                              ) : (
                                <img
                                  src={displaySrc}
                                  alt={`Page ${idx + 1}`}
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                                  referrerPolicy="no-referrer"
                                  onLoad={() => clearImageBroken(displaySrc)}
                                  onError={() => markImageBroken(displaySrc)}
                                />
                              )}
                              <div className="absolute top-1.5 left-1.5 px-2 py-0.5 bg-slate-950/80 backdrop-blur-sm rounded text-[11px] font-bold text-amber-400 border border-amber-500/30">
                                #{idx + 1}
                              </div>
                            </div>

                            {/* Actions overlay / footer */}
                            <div className="p-1.5 bg-slate-900 border-t border-slate-800 flex items-center justify-between">
                              <div className="flex items-center gap-1">
                                <button
                                  onClick={() => movePage(idx, 'up')}
                                  disabled={idx === 0}
                                  className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-30"
                                  title="Monter"
                                >
                                  <MoveUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => movePage(idx, 'down')}
                                  disabled={idx === pages.length - 1}
                                  className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-30"
                                  title="Descendre"
                                >
                                  <MoveDown className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              <button
                                onClick={() => removePage(idx)}
                                className="p-1 rounded text-red-400 hover:text-red-300 hover:bg-red-950/40"
                                title="Supprimer la page"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB 2: AMBIENT AUDIO ENGINE */}
          {activeTab === 'audio' && (
            <div className="space-y-6">
              {/* Audio Header Card */}
              <div className="p-5 bg-gradient-to-br from-amber-950/30 via-slate-900 to-slate-950 border border-amber-500/40 rounded-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-xl">
                <div className="flex items-center gap-3.5">
                  <div className="p-3 bg-amber-500/20 text-amber-400 rounded-xl border border-amber-500/40">
                    <Music className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-white flex items-center gap-2">
                      <span>Moteur Audio Immersif OZI Webtoon</span>
                      <span className="px-2 py-0.5 bg-amber-500/20 text-amber-400 border border-amber-500/30 text-[10px] uppercase font-bold rounded">
                        Synthesizer & Streaming
                      </span>
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Diffusez une bande-son synthétisée adaptative ou un flux audio hébergé lors de la lecture du chapitre.
                    </p>
                  </div>
                </div>

                {/* Play / Test Button */}
                <div className="flex items-center gap-3 w-full md:w-auto">
                  <button
                    type="button"
                    onClick={handleToggleAudioPlay}
                    className={`px-5 py-2.5 rounded-xl font-bold text-sm flex items-center gap-2.5 transition-all shadow-lg ${
                      isPlayingAudio
                        ? 'bg-amber-500 text-slate-950 shadow-amber-500/30 animate-pulse'
                        : 'bg-slate-800 hover:bg-slate-700 text-white border border-slate-600'
                    }`}
                  >
                    {isPlayingAudio ? (
                      <>
                        <Pause className="w-4 h-4 fill-current" />
                        <span>Mettre en Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4 fill-current" />
                        <span>Tester la Bande-Son</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Real-time Visualizer Canvas */}
              <div className="p-4 bg-slate-950 border border-slate-800 rounded-2xl">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-2">
                    <Radio className="w-3.5 h-3.5 text-amber-400" />
                    <span>Visualiseur de Fréquences (Web Audio API)</span>
                  </span>
                  <span className="text-xs text-amber-400 font-semibold">
                    {isPlayingAudio ? '● Signal Actif' : 'En attente'}
                  </span>
                </div>
                <canvas
                  ref={canvasRef}
                  width={800}
                  height={80}
                  className="w-full h-20 bg-slate-900/80 rounded-xl border border-slate-800/80"
                />
              </div>

              {/* Audio Presets Grid */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-3">
                  1. Choisissez un Préréglage d'Ambiance Sonore :
                </label>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {PRESET_OPTIONS.map((preset) => {
                    const isSelected = audioConfig.preset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handlePresetSelect(preset.id)}
                        className={`p-4 rounded-xl border text-left transition-all relative overflow-hidden bg-gradient-to-br ${preset.bg} ${
                          isSelected
                            ? 'ring-2 ring-amber-400 border-amber-400 shadow-lg shadow-amber-500/20'
                            : 'hover:border-slate-600 opacity-80 hover:opacity-100'
                        }`}
                      >
                        {isSelected && (
                          <div className="absolute top-2 right-2">
                            <CheckCircle2 className="w-4 h-4 text-amber-400 fill-amber-400/20" />
                          </div>
                        )}
                        <div className="flex items-start gap-3">
                          <span className="text-2xl">{preset.icon}</span>
                          <div>
                            <div className="font-bold text-white text-sm">{preset.name}</div>
                            <div className="text-xs text-slate-400 mt-1 leading-snug">{preset.desc}</div>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Custom Audio URL if selected */}
              <div className="p-4 bg-slate-950 border border-slate-800 rounded-xl space-y-3">
                <label className="block text-xs font-semibold text-slate-300">
                  URL du Fichier Audio MP3 / OGG / WAV (Hébergement LWS ou Externe)
                </label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={customAudioUrl}
                    onChange={(e) => setCustomAudioUrl(e.target.value)}
                    placeholder="https://ozibd.net/uploads/audio/mon_ost.mp3"
                    className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-white text-sm focus:border-amber-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Audio Fine-Tuning Controls */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 bg-slate-950 border border-slate-800 rounded-xl">
                {/* Volume Slider */}
                <div>
                  <div className="flex justify-between text-xs font-semibold text-slate-400 mb-2">
                    <span className="flex items-center gap-1.5">
                      <Volume2 className="w-3.5 h-3.5 text-amber-400" />
                      <span>Volume</span>
                    </span>
                    <span className="text-white font-bold">{Math.round(audioConfig.volume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={audioConfig.volume}
                    onChange={(e) => {
                      const vol = parseFloat(e.target.value);
                      setAudioConfig(prev => ({ ...prev, volume: vol }));
                      ambientAudio.setVolume(vol);
                    }}
                    className="w-full accent-amber-500 cursor-pointer"
                  />
                </div>

                {/* Switches */}
                <div className="flex flex-col justify-center space-y-2 md:col-span-2">
                  <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-300 font-medium">
                    <input
                      type="checkbox"
                      checked={audioConfig.loop}
                      onChange={(e) => setAudioConfig(prev => ({ ...prev, loop: e.target.checked }))}
                      className="accent-amber-500 rounded"
                    />
                    <span>Boucler en continu (Loop)</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-300 font-medium">
                    <input
                      type="checkbox"
                      checked={audioConfig.autoPlayOnScroll}
                      onChange={(e) => setAudioConfig(prev => ({ ...prev, autoPlayOnScroll: e.target.checked }))}
                      className="accent-amber-500 rounded"
                    />
                    <span>Lancer automatiquement au scroll</span>
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: MONETIZATION & CHAPTER DETAILS */}
          {activeTab === 'monetization' && (
            <div className="space-y-6">
              {/* Access Mode */}
              <div className="p-5 bg-slate-950 border border-slate-800 rounded-2xl space-y-4">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Coins className="w-4 h-4 text-amber-400" />
                  <span>Modèle d'Accès au Chapitre</span>
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setIsFree(true)}
                    className={`p-4 rounded-xl border text-left transition-all ${
                      isFree
                        ? 'border-emerald-500 bg-emerald-950/30 text-white shadow-lg'
                        : 'border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <div className="font-bold text-sm text-emerald-400 mb-1">Chapitre Gratuit (Accès Libre)</div>
                    <div className="text-xs text-slate-400">
                      Accessible immédiatement à tous les lecteurs sans dépense de Coins. Idéal pour les chapitres 1 à 3 d'accroche.
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsFree(false)}
                    className={`p-4 rounded-xl border text-left transition-all ${
                      !isFree
                        ? 'border-amber-500 bg-amber-950/30 text-white shadow-lg'
                        : 'border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <div className="font-bold text-sm text-amber-400 mb-1">Chapitre Payant (Verrouillé par Coins)</div>
                    <div className="text-xs text-slate-400">
                      Nécessite des Coins OZI pour être débloqué. Génère des revenus pour le créateur (Part 70%).
                    </div>
                  </button>
                </div>

                {!isFree && (
                  <div className="pt-3 border-t border-slate-800 flex items-center gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-400 mb-1">Coins Requis pour Débloquer</label>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          value={coinsRequired}
                          onChange={(e) => setCoinsRequired(Math.max(1, parseInt(e.target.value) || 15))}
                          className="w-28 bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2 text-white font-bold text-center focus:border-amber-500 focus:outline-none"
                        />
                        <span className="text-xs text-amber-400 font-semibold">Coins (~ {coinsRequired * 5} FCFA)</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Extra Details */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">Temps de Lecture Estimé (Minutes)</label>
                  <input
                    type="number"
                    value={readTimeMinutes}
                    onChange={(e) => {
                      setReadTimeManuallyEdited(true);
                      setReadTimeMinutes(Math.max(1, parseInt(e.target.value) || 5));
                    }}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-white font-medium focus:border-amber-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">Pitch / Résumé d'Accroche</label>
                  <textarea
                    rows={3}
                    value={summary}
                    onChange={(e) => setSummary(e.target.value)}
                    placeholder="Courte phrase résumant l'enjeu du chapitre..."
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-white text-sm focus:border-amber-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 border-t border-slate-800 bg-slate-950 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-400">
            {isNovelWork ? (
              <>
                <strong className="text-white">{novelWordCount.toLocaleString()}</strong> mots ({readTimeMinutes} min)
              </>
            ) : (
              <>{pages.length} page(s)</>
            )}{' '}
            • OST: <strong className="text-amber-400">{audioConfig.enabled ? audioConfig.preset : 'Silencieux'}</strong> • Accès: <strong className={isFree ? 'text-emerald-400' : 'text-amber-400'}>{isFree ? 'Gratuit' : `${coinsRequired} Coins`}</strong>
            {lastDraftSavedAt && (
              <span className="ml-2 text-emerald-400 font-semibold">
                • Brouillon auto {formatDraftTime(lastDraftSavedAt)}
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (hasMeaningfulChapterChanges(chapterDraftRef.current)) {
                  saveChapterDraft(series.id, chapter?.id || null, chapterDraftRef.current);
                }
                ambientAudio.stop();
                onClose();
              }}
              className="px-4 py-2 text-sm text-slate-300 hover:text-white font-semibold transition-colors cursor-pointer"
            >
              Fermer (garder brouillon)
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              className="px-5 py-2.5 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-slate-950 font-bold rounded-xl shadow-lg shadow-amber-500/20 flex items-center gap-2 text-sm transition-all active:scale-95"
            >
              <Save className="w-4 h-4" />
              <span>Enregistrer le Chapitre</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
