import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  BookMarked,
  BookOpen,
  Check,
  ExternalLink,
  Flame,
  Loader2,
  Mic2,
  Search,
  Sparkles,
  Square,
  Star,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import type {
  BootstrapPayload,
  CacheStats,
  DictEntrySummary,
  DictLookupResult,
  TtsSettings,
} from "../types";
import {
  SPEECH_RATES,
  VOICE_MODELS,
  speakText,
  stopSpeech,
  useTtsState,
} from "../utils/ttsPlayer";

/* ================= Reusable Neural Speak Button ================= */
export const SpeakButton: React.FC<{
  text: string;
  idKey: string;
  voice?: string;
  rate?: string;
  label?: string;
  size?: "xs" | "sm" | "md";
  className?: string;
}> = ({ text, idKey, voice, rate, label, size = "sm", className = "" }) => {
  const tts = useTtsState();
  const isThisActive =
    tts.activeKey === idKey &&
    (tts.status === "loading" || tts.status === "playing");
  const isLoading = tts.activeKey === idKey && tts.status === "loading";

  const padCls =
    size === "xs"
      ? "px-2 py-0.5 text-[11px] gap-1 rounded-md"
      : size === "md"
        ? "px-3.5 py-2 text-xs gap-1.5 rounded-xl"
        : "px-2.5 py-1 text-xs gap-1.5 rounded-lg";

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        speakText(text, idKey, { voice, rate });
      }}
      title={isThisActive ? "点击停止朗读" : "使用神经网络语音模型朗读"}
      className={`inline-flex items-center font-semibold transition-all cursor-pointer ${padCls} ${
        isThisActive
          ? "bg-indigo-600 text-white shadow-xs ring-2 ring-indigo-400/40"
          : "bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
      } ${className}`}
    >
      {isLoading ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : isThisActive ? (
        <Square className="h-3 w-3 fill-current" />
      ) : (
        <Volume2 className="h-3.5 w-3.5" />
      )}
      {label && <span>{isThisActive ? "停止" : label}</span>}
    </button>
  );
};

/* ================= Part A: Global Inline Selection / Double-Click Popover ================= */
export const SelectionDictionaryOverlay: React.FC<{
  data: BootstrapPayload;
  onRefresh: (partial: Partial<BootstrapPayload>) => void;
  onOpenFullDictionary: (word: string) => void;
  onOpenProblem: (pid: string) => void;
}> = ({ data, onRefresh, onOpenFullDictionary, onOpenProblem }) => {
  const [popover, setPopover] = useState<{
    x: number;
    y: number;
    query: string;
    loading: boolean;
    result: DictLookupResult | null;
  } | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);

  const ttsSettings = data.userState.ttsSettings;
  const enabled = ttsSettings?.selectionLookup !== false;

  useEffect(() => {
    if (!enabled) {
      setPopover(null);
      return;
    }

    const handleMouseUp = (e: MouseEvent) => {
      if (cardRef.current && cardRef.current.contains(e.target as Node)) {
        return;
      }
      const targetEl = e.target as HTMLElement | null;
      if (
        targetEl &&
        (targetEl.tagName === "INPUT" ||
          targetEl.tagName === "TEXTAREA" ||
          targetEl.tagName === "BUTTON" ||
          targetEl.tagName === "SELECT" ||
          targetEl.closest(".cm-editor") ||
          targetEl.closest("[data-no-dict-popup='true']"))
      ) {
        return;
      }

      setTimeout(async () => {
        const sel = window.getSelection();
        if (!sel || sel.isCollapsed) return;
        const raw = sel.toString().trim();
        // Trigger only on clean English words or short English phrases (2..48 chars)
        if (
          raw.length < 2 ||
          raw.length > 48 ||
          !/^[a-zA-Z][a-zA-Z\s'-]*[a-zA-Z]$/.test(raw)
        ) {
          return;
        }
        const wordCount = raw.split(/\s+/).length;
        if (wordCount > 4) return;

        const range = sel.getRangeAt(0);
        const rect = range.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) return;

        const maxW = 360;
        const clampedX = Math.max(
          16,
          Math.min(window.innerWidth - maxW - 20, rect.left)
        );
        const showAbove = rect.bottom + 275 > window.innerHeight;
        const clampedY = showAbove
          ? Math.max(46, rect.top - 255)
          : rect.bottom + 10;

        setPopover({
          x: clampedX,
          y: clampedY,
          query: raw,
          loading: true,
          result: null,
        });

        try {
          const res = await window.patCoach.lookupWord(raw);
          setPopover((prev) =>
            prev && prev.query === raw
              ? { ...prev, loading: false, result: res }
              : prev
          );
        } catch {
          setPopover((prev) =>
            prev && prev.query === raw ? { ...prev, loading: false } : prev
          );
        }
      }, 20);
    };

    const handleMouseDown = (e: MouseEvent) => {
      if (cardRef.current && !cardRef.current.contains(e.target as Node)) {
        setPopover(null);
      }
    };

    document.addEventListener("mouseup", handleMouseUp);
    document.addEventListener("mousedown", handleMouseDown);
    return () => {
      document.removeEventListener("mouseup", handleMouseUp);
      document.removeEventListener("mousedown", handleMouseDown);
    };
  }, [enabled]);

  if (!popover) return null;

  const res = popover.result;
  const bookmarked = res
    ? (data.userState.bookmarkedWords || []).includes(res.word.toLowerCase())
    : false;
  const mastered = res
    ? (data.userState.masteredWords || []).includes(res.word)
    : false;

  const handleToggleBookmark = async () => {
    if (!res) return;
    const next = await window.patCoach.updateProgress({
      toggleBookmark: res.word,
    });
    onRefresh(next);
  };

  const handleToggleMastered = async () => {
    if (!res) return;
    const next = await window.patCoach.updateProgress({
      toggleWord: res.word,
    });
    onRefresh(next);
  };

  return (
    <div
      ref={cardRef}
      style={{ left: popover.x, top: popover.y }}
      className="fixed z-50 w-[356px] rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl ring-1 ring-slate-900/5 animate-in fade-in duration-150"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono text-base font-bold text-slate-900">
              {res?.word || popover.query}
            </span>
            {res?.phonetic && (
              <span className="font-mono text-xs text-slate-500">
                /{res.phonetic}/
              </span>
            )}
            <SpeakButton
              text={res?.word || popover.query}
              idKey={`pop_${popover.query}`}
              voice={ttsSettings?.voice}
              rate={ttsSettings?.rate}
              size="xs"
              label="发音"
            />
          </div>
          {res?.tags && res.tags.length > 0 && (
            <div className="mt-1 flex flex-wrap gap-1">
              {res.tags.map((t) => (
                <span
                  key={t}
                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                    t.includes("PAT")
                      ? "bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-600/20"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {t}
                </span>
              ))}
              {res.patCount > 0 && (
                <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                  真题出现 {res.patCount} 次
                </span>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => setPopover(null)}
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {popover.loading ? (
        <div className="mt-3 flex items-center gap-2 text-xs text-slate-500">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
          正在查询 PAT 词典语料...
        </div>
      ) : res ? (
        <div className="mt-2.5 space-y-2.5">
          {res.patTip && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/90 px-2.5 py-2 text-[11.5px] leading-relaxed text-amber-950">
              <span className="font-bold text-amber-800">PAT 审题提示：</span>
              {res.patTip}
            </div>
          )}

          <div className="max-h-24 overflow-y-auto text-xs leading-relaxed text-slate-700 whitespace-pre-line">
            {res.zh}
          </div>

          {res.examples && res.examples.length > 0 && (
            <div className="rounded-xl bg-slate-50 p-2 text-[11px] text-slate-600">
              <div className="flex items-center justify-between text-[10.5px] font-semibold text-slate-500 mb-0.5">
                <span>真题原句 ({res.examples[0].pid})</span>
                <div className="flex items-center gap-1.5">
                  <SpeakButton
                    text={res.examples[0].sentence}
                    idKey={`pop_ex_${res.examples[0].pid}`}
                    voice={ttsSettings?.voice}
                    rate={ttsSettings?.rate}
                    size="xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setPopover(null);
                      onOpenProblem(res.examples[0].pid);
                    }}
                    className="text-indigo-600 hover:underline cursor-pointer"
                  >
                    看此题 &rarr;
                  </button>
                </div>
              </div>
              <div className="italic line-clamp-2">{res.examples[0].sentence}</div>
            </div>
          )}

          <div className="flex items-center justify-between border-t border-slate-100 pt-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleToggleBookmark}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                  bookmarked
                    ? "bg-amber-100 text-amber-800"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                <Star
                  className={`h-3 w-3 ${bookmarked ? "fill-amber-500 text-amber-500" : ""}`}
                />
                {bookmarked ? "已加生词本" : "加入生词本"}
              </button>

              {res.isPatCoreTerm && (
                <button
                  type="button"
                  onClick={handleToggleMastered}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                    mastered
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  <Check className="h-3 w-3" />
                  {mastered ? "核心词已掌握" : "标为核心词掌握"}
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                const target = res.word || popover.query;
                setPopover(null);
                onOpenFullDictionary(target);
              }}
              className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 cursor-pointer"
            >
              词典详情 &rarr;
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
};

/* ================= Part B: Slide-Over Smart Dictionary & Neural Voice Drawer ================= */
export const DictionaryDrawer: React.FC<{
  open: boolean;
  initialQuery?: string;
  data: BootstrapPayload;
  onClose: () => void;
  onRefresh: (partial: Partial<BootstrapPayload>) => void;
  onOpenProblem: (pid: string) => void;
  onNotify: (msg: string) => void;
}> = ({
  open,
  initialQuery = "",
  data,
  onClose,
  onRefresh,
  onOpenProblem,
  onNotify,
}) => {
  const [tab, setTab] = useState<"lookup" | "bookmarks" | "pat_top" | "voice">(
    "lookup"
  );
  const [query, setQuery] = useState(initialQuery || "contiguous");
  const [suggestions, setSuggestions] = useState<DictEntrySummary[]>([]);
  const [detail, setDetail] = useState<DictLookupResult | null>(null);
  const [bookmarksList, setBookmarksList] = useState<DictEntrySummary[]>([]);
  const [patTopList, setPatTopList] = useState<DictEntrySummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [cacheStats, setCacheStats] = useState<CacheStats | null>(null);

  const ttsSettings: TtsSettings = data.userState.ttsSettings || {
    voice: "en-US-JennyNeural",
    rate: "+0%",
    autoSpeakFlashcard: true,
    selectionLookup: true,
    autoCleanCacheOnExit: true,
  };

  const refreshCacheStats = useCallback(async () => {
    try {
      const st = await window.patCoach.getCacheStats();
      setCacheStats(st);
    } catch {
      // ignore
    }
  }, []);

  const runLookup = useCallback(async (word: string) => {
    const clean = word.trim();
    if (!clean) return;
    setLoading(true);
    setTab("lookup");
    try {
      const res = await window.patCoach.lookupWord(clean);
      setDetail(res);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const target = initialQuery.trim() || query.trim() || "contiguous";
    setQuery(target);
    runLookup(target);
  }, [open, initialQuery, runLookup]);

  useEffect(() => {
    if (!open) return;
    window.patCoach.searchDictionary(query, "search").then(setSuggestions);
  }, [open, query, data.userState.bookmarkedWords, data.userState.masteredWords]);

  useEffect(() => {
    if (!open) return;
    if (tab === "bookmarks") {
      window.patCoach.searchDictionary("", "bookmarks").then(setBookmarksList);
    } else if (tab === "pat_top") {
      window.patCoach.searchDictionary("", "pat_top").then(setPatTopList);
    } else if (tab === "voice") {
      refreshCacheStats();
    }
  }, [
    open,
    tab,
    data.userState.bookmarkedWords,
    data.userState.masteredWords,
  ]);

  if (!open) return null;

  const isDetailBookmarked = detail
    ? (data.userState.bookmarkedWords || []).includes(detail.word.toLowerCase())
    : false;
  const isDetailMastered = detail
    ? (data.userState.masteredWords || []).includes(detail.word)
    : false;

  const updateVoiceSetting = async (patch: Partial<TtsSettings>) => {
    stopSpeech();
    const next = await window.patCoach.updateProgress({
      ttsSettings: { ...ttsSettings, ...patch },
    });
    onRefresh(next);
    onNotify("语音模型与词典设置已保存");
  };

  return (
    <div
      data-no-dict-popup="true"
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="flex h-full w-[460px] max-w-full flex-col border-l border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600">
              <BookMarked className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-bold">
                PAT 智能词典 &amp; 神经网络语音插件
              </div>
              <div className="text-[11px] text-slate-400">
                内置 12,004 离线词条 + 179 题真题语料 + Microsoft Neural TTS
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Search Input Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runLookup(query);
          }}
          className="border-b border-slate-100 bg-slate-50/80 p-3.5"
        >
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="输入英文单词/短语，或中文反查（如：非递减、连通）..."
                className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
            >
              查询
            </button>
          </div>

          {/* Quick Autocomplete Pills */}
          {suggestions.length > 0 && (
            <div className="mt-2 flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {suggestions.slice(0, 6).map((s) => (
                <button
                  key={s.word}
                  type="button"
                  onClick={() => {
                    setQuery(s.word);
                    runLookup(s.word);
                  }}
                  className={`shrink-0 rounded-md px-2 py-0.5 font-mono text-[11px] transition-colors cursor-pointer ${
                    detail?.word === s.word
                      ? "bg-indigo-600 text-white"
                      : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-indigo-50 hover:text-indigo-700"
                  }`}
                >
                  {s.word}
                </button>
              ))}
            </div>
          )}
        </form>

        {/* Sub-navigation Tabs */}
        <div className="grid grid-cols-4 border-b border-slate-200 bg-white px-3 pt-2 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setTab("lookup")}
            className={`flex items-center justify-center gap-1.5 border-b-2 pb-2.5 transition-colors cursor-pointer ${
              tab === "lookup"
                ? "border-indigo-600 text-indigo-600"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" /> 查词详情
          </button>
          <button
            type="button"
            onClick={() => setTab("bookmarks")}
            className={`flex items-center justify-center gap-1.5 border-b-2 pb-2.5 transition-colors cursor-pointer ${
              tab === "bookmarks"
                ? "border-indigo-600 text-indigo-600"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <Star className="h-3.5 w-3.5" /> 生词本 (
            {(data.userState.bookmarkedWords || []).length})
          </button>
          <button
            type="button"
            onClick={() => setTab("pat_top")}
            className={`flex items-center justify-center gap-1.5 border-b-2 pb-2.5 transition-colors cursor-pointer ${
              tab === "pat_top"
                ? "border-indigo-600 text-indigo-600"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <Flame className="h-3.5 w-3.5" /> 真题高频
          </button>
          <button
            type="button"
            onClick={() => setTab("voice")}
            className={`flex items-center justify-center gap-1.5 border-b-2 pb-2.5 transition-colors cursor-pointer ${
              tab === "voice"
                ? "border-indigo-600 text-indigo-600"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <Mic2 className="h-3.5 w-3.5" /> 语音模型
          </button>
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === "lookup" && (
            <div>
              {loading ? (
                <div className="flex items-center gap-2 py-8 text-xs text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                  正在检索离线词库与真题例句...
                </div>
              ) : detail ? (
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <h2 className="font-mono text-2xl font-bold text-slate-900">
                          {detail.word}
                        </h2>
                        {detail.phonetic && (
                          <span className="font-mono text-sm text-slate-500">
                            /{detail.phonetic}/
                          </span>
                        )}
                        <SpeakButton
                          text={detail.word}
                          idKey={`drawer_word_${detail.word}`}
                          voice={ttsSettings.voice}
                          rate={ttsSettings.rate}
                          label="神经网络朗读"
                        />
                      </div>

                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {detail.tags.map((t) => (
                          <span
                            key={t}
                            className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                              t.includes("PAT")
                                ? "bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-600/20"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {t}
                          </span>
                        ))}
                        {detail.patCount > 0 && (
                          <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                            179道真题中出现 {detail.patCount} 次
                          </span>
                        )}
                        {detail.lemma && detail.lemma !== detail.word && (
                          <button
                            type="button"
                            onClick={() => {
                              setQuery(detail.lemma);
                              runLookup(detail.lemma);
                            }}
                            className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-indigo-600 hover:underline cursor-pointer"
                          >
                            词根原型: {detail.lemma}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Bookmark & Mastered Action Row */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const next = await window.patCoach.updateProgress({
                          toggleBookmark: detail.word,
                        });
                        onRefresh(next);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        isDetailBookmarked
                          ? "bg-amber-100 text-amber-900"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                      }`}
                    >
                      <Star
                        className={`h-3.5 w-3.5 ${
                          isDetailBookmarked
                            ? "fill-amber-500 text-amber-500"
                            : ""
                        }`}
                      />
                      {isDetailBookmarked ? "已收藏在生词本" : "加入我的生词本"}
                    </button>

                    {detail.isPatCoreTerm ? (
                      <button
                        type="button"
                        onClick={async () => {
                          const next = await window.patCoach.updateProgress({
                            toggleWord: detail.word,
                          });
                          onRefresh(next);
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                          isDetailMastered
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" />
                        {isDetailMastered ? "PAT核心词已掌握" : "标记PAT核心词掌握"}
                      </button>
                    ) : (
                      <span className="text-[11px] text-slate-400">
                        通用英语词（仅计入生词本，不混入 59 个 PAT 考纲核心词）
                      </span>
                    )}
                  </div>

                  {/* PAT Exam Special Guidance */}
                  {detail.patTip && (
                    <div className="rounded-2xl border border-amber-200 bg-amber-50/90 p-3.5 text-xs leading-relaxed text-amber-950">
                      <div className="mb-1 flex items-center gap-1.5 font-bold text-amber-800">
                        <Sparkles className="h-3.5 w-3.5" />
                        PAT 甲级考场算法专属排雷
                      </div>
                      <div>{detail.patTip}</div>
                    </div>
                  )}

                  {/* Chinese Definitions */}
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-2">
                    <div className="text-[11px] font-bold text-slate-500">
                      中文多词性释义
                    </div>
                    <div className="text-xs leading-relaxed text-slate-800 whitespace-pre-line">
                      {detail.zh}
                    </div>
                    {detail.en && (
                      <div className="border-t border-slate-200/70 pt-2 text-[11.5px] italic text-slate-500">
                        EN: {detail.en}
                      </div>
                    )}
                  </div>

                  {/* Real PAT Corpus Examples */}
                  {detail.examples && detail.examples.length > 0 && (
                    <div className="space-y-2.5">
                      <div className="text-xs font-bold text-slate-800">
                        PAT 甲级真题原句语境（点击喇叭听真题长句发音）
                      </div>
                      {detail.examples.map((ex, idx) => (
                        <div
                          key={idx}
                          className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-2 shadow-2xs"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-indigo-700">
                              {ex.pid} · {ex.title}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <SpeakButton
                                text={ex.sentence}
                                idKey={`drawer_ex_${ex.pid}_${idx}`}
                                voice={ttsSettings.voice}
                                rate={ttsSettings.rate}
                                size="xs"
                                label="朗读原句"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onOpenProblem(ex.pid);
                                }}
                                className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 cursor-pointer"
                              >
                                去做题 <ExternalLink className="h-2.5 w-2.5" />
                              </button>
                            </div>
                          </div>
                          <p className="text-xs leading-relaxed text-slate-700">
                            {ex.sentence}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          )}

          {tab === "bookmarks" && (
            <div className="space-y-2.5">
              {bookmarksList.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500">
                  生词本还是空的。在沙箱阅读「官方英文原题」时，鼠标划选任意不熟的单词即可一键加入生词本！
                </div>
              ) : (
                bookmarksList.map((item) => (
                  <div
                    key={item.word}
                    onClick={() => {
                      setQuery(item.word);
                      runLookup(item.word);
                    }}
                    className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-3 hover:border-indigo-300 cursor-pointer"
                  >
                    <div className="min-w-0 pr-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold text-slate-900">
                          {item.word}
                        </span>
                        {item.phonetic && (
                          <span className="font-mono text-xs text-slate-400">
                            /{item.phonetic}/
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 truncate text-xs text-slate-600">
                        {item.zhShort}
                      </div>
                    </div>
                    <SpeakButton
                      text={item.word}
                      idKey={`bm_${item.word}`}
                      voice={ttsSettings.voice}
                      rate={ttsSettings.rate}
                      size="xs"
                    />
                  </div>
                ))
              )}
            </div>
          )}

          {tab === "pat_top" && (
            <div className="space-y-2">
              <div className="mb-2 text-xs text-slate-500">
                按全量 179 道 PAT 甲级真题出现频次与核心审题权重排序：
              </div>
              {patTopList.map((item, idx) => (
                <div
                  key={item.word}
                  onClick={() => {
                    setQuery(item.word);
                    runLookup(item.word);
                  }}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 hover:border-indigo-300 cursor-pointer"
                >
                  <div className="min-w-0 pr-3">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] font-bold text-slate-400">
                        #{idx + 1}
                      </span>
                      <span className="font-mono text-sm font-bold text-slate-900">
                        {item.word}
                      </span>
                      {item.patCount > 0 && (
                        <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                          {item.patCount}次
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 truncate text-xs text-slate-600">
                      {item.patTip || item.zhShort}
                    </div>
                  </div>
                  <SpeakButton
                    text={item.word}
                    idKey={`top_${item.word}`}
                    voice={ttsSettings.voice}
                    rate={ttsSettings.rate}
                    size="xs"
                  />
                </div>
              ))}
            </div>
          )}

          {tab === "voice" && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-indigo-100 bg-indigo-50/70 p-4 text-xs leading-relaxed text-indigo-950">
                <div className="font-bold text-indigo-800 mb-1">
                  🎙️ Microsoft Edge Neural TTS 神经网络语音引擎已就绪
                </div>
                采用真人级深度神经网络声学模型合成英语发音，运行期听过的词句在本次会话内零延迟复用，关闭软件时默认自动清空所有临时音频与评测缓存（不留垃圾文件，不影响学习进度与生词本）。
              </div>

              {/* Voice Model Selection */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-800">
                  选择神经网络发音人模型（Voice Model）
                </label>
                <div className="space-y-2">
                  {VOICE_MODELS.map((vm) => {
                    const active = ttsSettings.voice === vm.id;
                    return (
                      <div
                        key={vm.id}
                        onClick={() => updateVoiceSetting({ voice: vm.id })}
                        className={`flex items-center justify-between rounded-xl border p-3 transition-all cursor-pointer ${
                          active
                            ? "border-indigo-600 bg-indigo-50/40 ring-2 ring-indigo-500/15"
                            : "border-slate-200 hover:border-slate-300"
                        }`}
                      >
                        <div>
                          <div className="text-xs font-bold text-slate-900">
                            {vm.label}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            {vm.desc}
                          </div>
                        </div>
                        <SpeakButton
                          text="In case of a tie, output the smallest contiguous subsequence."
                          idKey={`preview_${vm.id}`}
                          voice={vm.id}
                          rate={ttsSettings.rate}
                          size="xs"
                          label="试听"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Speech Rate */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-800">
                  朗读语速（Speech Rate）
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {SPEECH_RATES.map((sr) => (
                    <button
                      key={sr.id}
                      type="button"
                      onClick={() => updateVoiceSetting({ rate: sr.id })}
                      className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-all cursor-pointer ${
                        ttsSettings.rate === sr.id
                          ? "border-indigo-600 bg-indigo-600 text-white"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {sr.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Interactive Toggles */}
              <div className="space-y-3 rounded-2xl border border-slate-200 p-4">
                <label className="flex items-center justify-between cursor-pointer">
                  <div>
                    <div className="text-xs font-bold text-slate-800">
                      鼠标划选 / 双击英文单词即弹词典浮窗
                    </div>
                    <div className="text-[11px] text-slate-500">
                      在英文原题或任意页面双击英文词立即查释义与发音
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={ttsSettings.selectionLookup !== false}
                    onChange={(e) =>
                      updateVoiceSetting({ selectionLookup: e.target.checked })
                    }
                    className="h-4 w-4 accent-indigo-600"
                  />
                </label>

                <label className="flex items-center justify-between border-t border-slate-100 pt-3 cursor-pointer">
                  <div>
                    <div className="text-xs font-bold text-slate-800">
                      今日闪卡闯关时自动朗读单词发音
                    </div>
                    <div className="text-[11px] text-slate-500">
                      切换单词闪卡时自动调用神经网络模型发音磨耳朵
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={ttsSettings.autoSpeakFlashcard !== false}
                    onChange={(e) =>
                      updateVoiceSetting({
                        autoSpeakFlashcard: e.target.checked,
                      })
                    }
                    className="h-4 w-4 accent-indigo-600"
                  />
                </label>

                <label className="flex items-center justify-between border-t border-slate-100 pt-3 cursor-pointer">
                  <div>
                    <div className="text-xs font-bold text-slate-800">
                      每次关闭软件时自动清理临时缓存（默认开启）
                    </div>
                    <div className="text-[11px] text-slate-500">
                      退出时自动清空语音合成临时文件、Python 评测临时脚本与浏览器运行缓存（永久保留刷题进度与生词本）
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={ttsSettings.autoCleanCacheOnExit !== false}
                    onChange={async (e) => {
                      await updateVoiceSetting({
                        autoCleanCacheOnExit: e.target.checked,
                      });
                      refreshCacheStats();
                    }}
                    className="h-4 w-4 accent-indigo-600"
                  />
                </label>
              </div>

              {/* Manual Cache Inspection & Purge Card */}
              <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                <div>
                  <div className="text-xs font-bold text-slate-800">
                    当前会话临时音频缓存
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    {cacheStats
                      ? `${cacheStats.fileCount} 个临时音频 · 共 ${cacheStats.totalKb} KB`
                      : "正在统计..."}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    stopSpeech();
                    const res = await window.patCoach.clearCacheNow();
                    await refreshCacheStats();
                    onNotify(
                      `已清空临时缓存（清理 ${res.removedFiles} 个文件，释放 ${res.freedKb} KB）`
                    );
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                  立即清理缓存
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
