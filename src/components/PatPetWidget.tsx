import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Brain,
  Check,
  Code2,
  Eye,
  ExternalLink,
  Maximize2,
  Minimize2,
  Pause,
  Pin,
  Play,
  RotateCcw,
  Sparkles,
  Timer,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type {
  BootstrapPayload,
  LexiconWord,
  PetCommand,
  PetStateSnapshot,
  TimerPhase,
} from "../types";
import { SpeakButton } from "./DictionaryPlugin";

export function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  }
  return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

export function getPhaseBudgetsByScore(score?: number): {
  readingBudgetSec: number;
  analysisBudgetSec: number;
  codingBudgetSec: number;
} {
  if (score === 20) {
    return { readingBudgetSec: 180, analysisBudgetSec: 240, codingBudgetSec: 660 };
  }
  if (score === 30) {
    return { readingBudgetSec: 420, analysisBudgetSec: 720, codingBudgetSec: 1860 };
  }
  return { readingBudgetSec: 300, analysisBudgetSec: 480, codingBudgetSec: 1320 };
}

// Gentle Web Audio pop/chime (zero OS media widget side effects)
let petAudioCtx: AudioContext | null = null;
function playPetChime(kind: "pop" | "prompt" | "phase" | "celebrate", muted: boolean) {
  if (muted) return;
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    if (!petAudioCtx) petAudioCtx = new AC({ latencyHint: "interactive" });
    if (petAudioCtx.state === "suspended") {
      petAudioCtx.resume().catch(() => {});
    }
    const now = petAudioCtx.currentTime;
    const playNote = (freq: number, startOffset: number, dur: number, vol = 0.08) => {
      if (!petAudioCtx) return;
      const osc = petAudioCtx.createOscillator();
      const gain = petAudioCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(vol, now + startOffset + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + dur);
      osc.connect(gain);
      gain.connect(petAudioCtx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + dur + 0.02);
    };

    if (kind === "pop") {
      playNote(587.3, 0, 0.075, 0.06);
      playNote(784.0, 0.04, 0.09, 0.05);
    } else if (kind === "prompt") {
      playNote(659.25, 0, 0.11, 0.07);
      playNote(880.0, 0.09, 0.14, 0.065);
    } else if (kind === "phase") {
      playNote(523.25, 0, 0.09, 0.065);
      playNote(659.25, 0.07, 0.12, 0.065);
    } else if (kind === "celebrate") {
      playNote(523.25, 0, 0.1, 0.07);
      playNote(659.25, 0.08, 0.1, 0.07);
      playNote(783.99, 0.16, 0.12, 0.075);
      playNote(1046.5, 0.25, 0.22, 0.08);
    }
  } catch {
    // ignore audio unavailability
  }
}

type PetMood = "idle" | "prompt" | "reading" | "analysis" | "coding" | "overtime" | "celebrate";

const PatChibiSvg: React.FC<{ mood: PetMood; flipped?: boolean }> = ({
  mood,
  flipped = false,
}) => {
  const isHappy = mood === "celebrate";
  const isThinking = mood === "analysis";
  const isReading = mood === "reading";
  const isCoding = mood === "coding";
  const isOvertime = mood === "overtime";
  const isPrompt = mood === "prompt";

  return (
    <svg
      viewBox="0 0 112 112"
      className="h-[88px] w-[88px] overflow-visible drop-shadow-[0_8px_14px_rgba(30,41,59,0.28)]"
      style={{
        transform: flipped ? "scaleX(-1)" : undefined,
        transition: "transform 0.25s ease",
      }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="patHairGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#6384dc" />
          <stop offset="100%" stopColor="#3b539e" />
        </linearGradient>
        <linearGradient id="patDressGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#e2e8f0" />
        </linearGradient>
        <linearGradient id="patBowGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#2563eb" />
        </linearGradient>
      </defs>

      {/* Soft ground shadow */}
      <ellipse cx="56" cy="105" rx="28" ry="5" fill="#0f172a" opacity="0.16" />

      {/* Back Hair Silhouette (Whale-tail twin flow inspired by DSH chibi) */}
      <path
        d="M23 56 C15 68 15 87 26 96 C33 93 36 86 38 78 L74 78 C76 86 79 93 86 96 C97 87 97 68 89 56 Z"
        fill="#354a8a"
        stroke="#1e293b"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />

      {/* Cute little whale-fin side ears / hair ornaments */}
      <path
        d="M21 56 C10 58 8 69 17 72 C21 73 25 69 27 64 Z"
        fill="#4f6bc2"
        stroke="#1e293b"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path
        d="M91 56 C102 58 104 69 95 72 C91 73 87 69 85 64 Z"
        fill="#4f6bc2"
        stroke="#1e293b"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />

      {/* Frilly Maid / Coach Headband */}
      <path
        d="M27 36 C32 22 44 17 56 17 C68 17 80 22 85 36"
        fill="none"
        stroke="#ffffff"
        strokeWidth="8.5"
        strokeLinecap="round"
      />
      <path
        d="M25 36 C30 21 43 15 56 15 C69 15 82 21 87 36"
        fill="none"
        stroke="#1e293b"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      {/* Bouncing Ahoge */}
      <path
        d="M55 17 C54 6 66 4 71 11 C65 11 61 13 59 18"
        fill="#4f6bc2"
        stroke="#1e293b"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Small side blue ribbon */}
      <g transform="translate(82, 37) rotate(16)">
        <ellipse cx="-4" cy="0" rx="5" ry="3.2" fill="#38bdf8" stroke="#1e293b" strokeWidth="1.8" />
        <ellipse cx="4" cy="0" rx="5" ry="3.2" fill="#38bdf8" stroke="#1e293b" strokeWidth="1.8" />
        <circle cx="0" cy="0" r="2.3" fill="#e0f2fe" stroke="#1e293b" strokeWidth="1.5" />
      </g>

      {/* Body / Collar */}
      <path
        d="M36 82 C36 74 44 72 56 72 C68 72 76 74 76 82 L79 98 C72 102 40 102 33 98 Z"
        fill="url(#patDressGrad)"
        stroke="#1e293b"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      {/* Navy Bowtie with Diamond Gem */}
      <path
        d="M56 85 L43 79 L45 91 Z M56 85 L69 79 L67 91 Z"
        fill="#273663"
        stroke="#1e293b"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <polygon
        points="56,81 60,85 56,89 52,85"
        fill="#67e8f9"
        stroke="#1e293b"
        strokeWidth="1.6"
      />

      {/* Main Hair Dome */}
      <ellipse
        cx="56"
        cy="49"
        rx="33"
        ry="29"
        fill="url(#patHairGrad)"
        stroke="#1e293b"
        strokeWidth="2.6"
      />

      {/* Face */}
      <path
        d="M29 52 C29 69 39 77 56 77 C73 77 83 69 83 52 C83 41 72 35 56 35 C40 35 29 41 29 52 Z"
        fill="#fff1eb"
        stroke="#1e293b"
        strokeWidth="2.4"
      />

      {/* Front Hair Bangs */}
      <path
        d="M25 51 C27 33 41 25 56 25 C71 25 85 33 87 51 C82 47 78 42 75 38 C73 45 69 49 65 51 C64 44 61 39 58 36 C56 44 52 48 48 51 C46 44 43 39 40 37 C37 44 32 48 25 51 Z"
        fill="url(#patHairGrad)"
        stroke="#1e293b"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      {/* Hair specular highlight */}
      <path
        d="M42 32 C46 29 52 29 55 31"
        fill="none"
        stroke="#93c5fd"
        strokeWidth="3.2"
        strokeLinecap="round"
        opacity="0.8"
      />
      <circle cx="64" cy="31" r="2.2" fill="#93c5fd" opacity="0.8" />

      {/* Cheeks */}
      <ellipse cx="36.5" cy="64.5" rx="4.5" ry="2.4" fill="#fda4af" opacity="0.7" />
      <ellipse cx="75.5" cy="64.5" rx="4.5" ry="2.4" fill="#fda4af" opacity="0.7" />

      {/* Eyes */}
      {isHappy ? (
        <g stroke="#1e293b" strokeWidth="2.8" strokeLinecap="round" fill="none">
          <path d="M38 58 Q43.5 52 49 58" />
          <path d="M63 58 Q68.5 52 74 58" />
        </g>
      ) : (
        <g className="pat-eye-blink">
          {/* Left Eye */}
          <rect x="37.5" y="51.5" width="12.5" height="12.5" rx="6" fill="#273b7a" stroke="#1e293b" strokeWidth="2" />
          <circle cx="41.5" cy="55.2" r="2.3" fill="#ffffff" />
          <circle cx="46.2" cy="60.5" r="1.4" fill="#93c5fd" />
          <path d="M36 50.5 L51 50.5" stroke="#1e293b" strokeWidth="2.8" strokeLinecap="round" />

          {/* Right Eye */}
          <rect x="62" y="51.5" width="12.5" height="12.5" rx="6" fill="#273b7a" stroke="#1e293b" strokeWidth="2" />
          <circle cx="66" cy="55.2" r="2.3" fill="#ffffff" />
          <circle cx="70.7" cy="60.5" r="1.4" fill="#93c5fd" />
          <path d="M61 50.5 L76 50.5" stroke="#1e293b" strokeWidth="2.8" strokeLinecap="round" />
        </g>
      )}

      {/* Mouth */}
      {isHappy || isPrompt ? (
        <path
          d="M52 67 Q56 71.5 60 67"
          fill="none"
          stroke="#1e293b"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      ) : isOvertime ? (
        <ellipse cx="56" cy="68.5" rx="2.6" ry="2.2" fill="#fb7185" stroke="#1e293b" strokeWidth="1.7" />
      ) : (
        <path
          d="M53.5 68 Q56 70 58.5 68"
          fill="none"
          stroke="#1e293b"
          strokeWidth="2"
          strokeLinecap="round"
        />
      )}

      {/* Mood Accessory: Reading Glasses + Mini Open Book */}
      {isReading && (
        <g>
          <circle cx="43.8" cy="57.8" r="8.2" fill="#e0f2fe" fillOpacity="0.22" stroke="#0284c7" strokeWidth="1.9" />
          <circle cx="68.2" cy="57.8" r="8.2" fill="#e0f2fe" fillOpacity="0.22" stroke="#0284c7" strokeWidth="1.9" />
          <line x1="52" y1="57.8" x2="60" y2="57.8" stroke="#0284c7" strokeWidth="1.9" />
          {/* Mini open book held in front */}
          <g transform="translate(36, 82)">
            <path d="M2 5 Q11 2 20 6 Q29 2 38 5 L38 18 Q29 15 20 19 Q11 15 2 18 Z" fill="#f0f9ff" stroke="#0284c7" strokeWidth="2" strokeLinejoin="round" />
            <line x1="20" y1="6" x2="20" y2="19" stroke="#0284c7" strokeWidth="1.8" />
            <line x1="6" y1="9" x2="16" y2="10" stroke="#7dd3fc" strokeWidth="1.6" strokeLinecap="round" />
            <line x1="24" y1="10" x2="34" y2="9" stroke="#7dd3fc" strokeWidth="1.6" strokeLinecap="round" />
          </g>
        </g>
      )}

      {/* Mood Accessory: Analysis Glowing Lightbulb */}
      {isThinking && (
        <g className="pat-bulb-pulse" transform="translate(82, 8)">
          <circle cx="11" cy="11" r="9.5" fill="#fef08a" stroke="#d97706" strokeWidth="2" />
          <path d="M8 14 C8 10 14 10 14 14" fill="none" stroke="#b45309" strokeWidth="1.8" strokeLinecap="round" />
          <rect x="8.5" y="19.5" width="5" height="3.5" rx="1" fill="#94a3b8" stroke="#1e293b" strokeWidth="1.4" />
          <line x1="11" y1="-2" x2="11" y2="0.5" stroke="#f59e0b" strokeWidth="2" strokeLinecap="round" />
          <line x1="22" y1="11" x2="24.5" y2="11" stroke="#f59e0b" strokeWidth="2" strokeLinecap="round" />
          <line x1="19" y1="3" x2="21" y2="1" stroke="#f59e0b" strokeWidth="2" strokeLinecap="round" />
        </g>
      )}

      {/* Mood Accessory: Coding Emerald </> Badge */}
      {isCoding && (
        <g transform="translate(76, 75)">
          <rect x="0" y="0" width="28" height="19" rx="6" fill="#0f172a" stroke="#10b981" strokeWidth="2" />
          <text
            x="14"
            y="13"
            textAnchor="middle"
            fontSize="9.5"
            fontWeight="700"
            fontFamily="monospace"
            fill="#34d399"
          >
            {"</>"}
          </text>
        </g>
      )}

      {/* Mood Accessory: Overtime Anime Sweat Drop */}
      {isOvertime && (
        <path
          d="M84 42 C84 42 89 49 89 52.5 C89 55.3 86.8 57.5 84 57.5 C81.2 57.5 79 55.3 79 52.5 C79 49 84 42 84 42 Z"
          fill="#38bdf8"
          stroke="#0284c7"
          strokeWidth="1.8"
        />
      )}

      {/* Mood Accessory: Celebration Sparkles */}
      {isHappy && (
        <g fill="#facc15" stroke="#ca8a04" strokeWidth="1.2">
          <path d="M18 22 L20 27 L25 29 L20 31 L18 36 L16 31 L11 29 L16 27 Z" />
          <path d="M93 18 L94.8 22.2 L99 24 L94.8 25.8 L93 30 L91.2 25.8 L87 24 L91.2 22.2 Z" />
        </g>
      )}
    </svg>
  );
};

interface PatPetWidgetProps {
  mode: "in-app" | "os-hud";
  petState: PetStateSnapshot;
  wordsPool?: LexiconWord[];
  onCommand: (cmd: PetCommand) => void;
  onToggleHud?: () => void;
  onWordMastered?: (word: string) => void;
  onInteractiveEnter?: () => void;
  onInteractiveLeave?: () => void;
}

const PHASE_META: Record<
  Exclude<TimerPhase, "idle">,
  {
    label: string;
    short: string;
    desc: string;
    color: string;
    bg: string;
    ring: string;
    bar: string;
    icon: React.ReactNode;
  }
> = {
  reading: {
    label: "阅读时间",
    short: "阅读",
    desc: "读懂英文题干 & 输入输出规范",
    color: "text-sky-700",
    bg: "bg-sky-50 border-sky-200",
    ring: "ring-sky-400/50",
    bar: "bg-sky-500",
    icon: <BookOpen className="h-3.5 w-3.5 text-sky-600" />,
  },
  analysis: {
    label: "审题时间",
    short: "审题",
    desc: "理清算法数据结构 & 边界防坑",
    color: "text-violet-700",
    bg: "bg-violet-50 border-violet-200",
    ring: "ring-violet-400/50",
    bar: "bg-violet-500",
    icon: <Brain className="h-3.5 w-3.5 text-violet-600" />,
  },
  coding: {
    label: "编码调试",
    short: "编码",
    desc: "Python 3 编写与样例评测",
    color: "text-emerald-700",
    bg: "bg-emerald-50 border-emerald-200",
    ring: "ring-emerald-400/50",
    bar: "bg-emerald-500",
    icon: <Code2 className="h-3.5 w-3.5 text-emerald-600" />,
  },
};

export const PatPetWidget: React.FC<PatPetWidgetProps> = ({
  mode,
  petState,
  wordsPool = [],
  onCommand,
  onToggleHud,
  onWordMastered,
  onInteractiveEnter,
  onInteractiveLeave,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [panelTab, setPanelTab] = useState<"timer" | "flashcard">("timer");
  const [muted, setMuted] = useState<boolean>(() => {
    try {
      return localStorage.getItem("pat_pet_muted") === "1";
    } catch {
      return false;
    }
  });
  const [pressed, setPressed] = useState(false);
  const [wordIdx, setWordIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [localWords, setLocalWords] = useState<LexiconWord[]>(wordsPool);

  // In-app draggable dock state (right-bottom default, snaps to left or right edge!)
  const [dockSide, setDockSide] = useState<"right" | "left">(() => {
    try {
      return localStorage.getItem("pat_pet_side") === "left" ? "left" : "right";
    } catch {
      return "right";
    }
  });
  const [offsetBottom, setOffsetBottom] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem("pat_pet_bottom"));
      return Number.isFinite(saved) && saved >= 12 && saved <= 520 ? saved : 18;
    } catch {
      return 18;
    }
  });
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);

  const suppressNextClickRef = useRef(false);
  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startClientX: number;
    startClientY: number;
    lastScreenX: number;
    lastScreenY: number;
    originX: number;
    originY: number;
  }>({
    active: false,
    moved: false,
    startClientX: 0,
    startClientY: 0,
    lastScreenX: 0,
    lastScreenY: 0,
    originX: 0,
    originY: 0,
  });

  useEffect(() => {
    if (wordsPool.length > 0) {
      setLocalWords(wordsPool);
    }
  }, [wordsPool]);

  // In OS HUD mode, load unmastered words once for mini flashcard tab
  const loadHudWords = useCallback(async () => {
    if (mode !== "os-hud") return;
    try {
      const boot: BootstrapPayload = await window.patCoach.bootstrap();
      const mastered = new Set(boot.userState.masteredWords || []);
      const pool: LexiconWord[] = [];
      for (const mod of boot.englishAnalysis.lexiconModules) {
        for (const w of mod.words) {
          if (!mastered.has(w.word)) pool.push({ ...w, moduleName: mod.module });
        }
      }
      setLocalWords(pool);
    } catch {
      // ignore
    }
  }, [mode]);

  useEffect(() => {
    if (mode === "os-hud") {
      loadHudWords();
    }
  }, [loadHudWords, mode]);

  // Chime gently when prompt opens or AC celebration arrives
  const prevPromptRef = useRef(false);
  const prevCelebrateRef = useRef<string | null>(null);
  useEffect(() => {
    if (petState.promptOpen && !prevPromptRef.current) {
      playPetChime("prompt", muted);
    }
    prevPromptRef.current = petState.promptOpen;
  }, [muted, petState.promptOpen]);

  useEffect(() => {
    if (petState.celebrationMsg && petState.celebrationMsg !== prevCelebrateRef.current) {
      playPetChime("celebrate", muted);
    }
    prevCelebrateRef.current = petState.celebrationMsg;
  }, [muted, petState.celebrationMsg]);

  const toggleMute = () => {
    setMuted((m) => {
      const next = !m;
      try {
        localStorage.setItem("pat_pet_muted", next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  };

  // Compute current phase & overtime status
  const activePhase = petState.phase;
  const activePhaseSec =
    activePhase === "reading"
      ? petState.readingSec
      : activePhase === "analysis"
      ? petState.analysisSec
      : activePhase === "coding"
      ? petState.codingSec
      : 0;
  const activePhaseBudget =
    activePhase === "reading"
      ? petState.readingBudgetSec
      : activePhase === "analysis"
      ? petState.analysisBudgetSec
      : activePhase === "coding"
      ? petState.codingBudgetSec
      : 0;
  const isOvertime =
    petState.running &&
    activePhase !== "idle" &&
    activePhaseBudget > 0 &&
    activePhaseSec > activePhaseBudget;

  const mood: PetMood = petState.celebrationMsg
    ? "celebrate"
    : petState.promptOpen
    ? "prompt"
    : isOvertime
    ? "overtime"
    : activePhase === "reading"
    ? "reading"
    : activePhase === "analysis"
    ? "analysis"
    : activePhase === "coding"
    ? "coding"
    : "idle";

  const totalSec = petState.readingSec + petState.analysisSec + petState.codingSec;
  const totalBudget =
    petState.readingBudgetSec + petState.analysisBudgetSec + petState.codingBudgetSec;

  const handleAvatarPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setPressed(true);
    playPetChime("pop", muted);

    const rect = e.currentTarget.getBoundingClientRect();
    dragRef.current = {
      active: true,
      moved: false,
      startClientX: e.clientX,
      startClientY: e.clientY,
      lastScreenX: e.screenX,
      lastScreenY: e.screenY,
      originX: rect.left,
      originY: rect.top,
    };
  };

  const handleAvatarPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragRef.current.active) return;
    const dxTotal = e.clientX - dragRef.current.startClientX;
    const dyTotal = e.clientY - dragRef.current.startClientY;
    if (!dragRef.current.moved && Math.hypot(dxTotal, dyTotal) > 5) {
      dragRef.current.moved = true;
    }
    if (!dragRef.current.moved) return;

    if (mode === "os-hud") {
      const sdx = e.screenX - dragRef.current.lastScreenX;
      const sdy = e.screenY - dragRef.current.lastScreenY;
      dragRef.current.lastScreenX = e.screenX;
      dragRef.current.lastScreenY = e.screenY;
      if (sdx !== 0 || sdy !== 0) {
        window.patCoach.moveHudBy(sdx, sdy);
      }
    } else {
      const nextX = Math.max(
        10,
        Math.min(window.innerWidth - 102, dragRef.current.originX + dxTotal)
      );
      const nextY = Math.max(
        56,
        Math.min(window.innerHeight - 102, dragRef.current.originY + dyTotal)
      );
      setDragPos({ x: nextX, y: nextY });
    }
  };

  const handleAvatarPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setPressed(false);
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;
    dragRef.current.moved = false;

    if (wasMoved && mode === "in-app" && dragPos) {
      suppressNextClickRef.current = true;
      // Snap cleanly to nearest horizontal edge (left or right), just like dsh-whale-widget
      const centerX = dragPos.x + 44;
      const nextSide: "left" | "right" =
        centerX < window.innerWidth / 2 ? "left" : "right";
      const nextBottom = Math.max(
        14,
        Math.min(window.innerHeight - 160, window.innerHeight - dragPos.y - 92)
      );
      setDockSide(nextSide);
      setOffsetBottom(nextBottom);
      setDragPos(null);
      try {
        localStorage.setItem("pat_pet_side", nextSide);
        localStorage.setItem("pat_pet_bottom", String(Math.round(nextBottom)));
      } catch {
        // ignore
      }
      return;
    }

    if (wasMoved) {
      suppressNextClickRef.current = true;
    }
  };

  const handleAvatarClick = () => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    if (petState.celebrationMsg) {
      onCommand({ type: "clear_celebration" });
    }
    setExpanded((v) => !v);
  };

  const startPhase = (phase: Exclude<TimerPhase, "idle">) => {
    playPetChime("phase", muted);
    onCommand({ type: "start_phase", phase });
  };

  const currentWord =
    localWords.length > 0 ? localWords[wordIdx % localWords.length] : null;

  const markWordMastered = async () => {
    if (!currentWord) return;
    if (onWordMastered) {
      onWordMastered(currentWord.word);
    } else {
      await window.patCoach.updateProgress({ toggleWord: currentWord.word });
      await loadHudWords();
    }
    setRevealed(false);
  };

  // Positioning styles
  const wrapperStyle: React.CSSProperties =
    mode === "os-hud"
      ? {
          position: "fixed",
          right: 14,
          bottom: 10,
          zIndex: 40,
        }
      : dragPos
      ? {
          position: "fixed",
          left: dragPos.x,
          top: dragPos.y,
          zIndex: 45,
        }
      : {
          position: "fixed",
          bottom: offsetBottom,
          ...(dockSide === "right" ? { right: 18 } : { left: 238 }),
          zIndex: 45,
        };

  const alignBubbleClass =
    mode === "in-app" && dockSide === "left" && !dragPos
      ? "items-start"
      : "items-end";

  const tailAlignClass =
    mode === "in-app" && dockSide === "left" && !dragPos
      ? "self-start ml-9"
      : "self-end mr-9";

  const showExpandedCard = expanded;
  const showCelebrationBubble = !expanded && Boolean(petState.celebrationMsg);
  const showAutoPromptBubble =
    !expanded && !showCelebrationBubble && petState.promptOpen && Boolean(petState.problem);
  const showCompactLivePill =
    !expanded &&
    !showCelebrationBubble &&
    !showAutoPromptBubble &&
    (petState.running || totalSec > 0);

  return (
    <div
      style={wrapperStyle}
      className={`pointer-events-none flex flex-col ${alignBubbleClass} select-none`}
    >
      {/* 1. EXPANDED PET CARD (Clean 2-tab bubble: Separated Reading/Analysis/Coding Timer + Quick Word Card) */}
      {showExpandedCard && (
        <div
          onMouseEnter={onInteractiveEnter}
          onMouseLeave={onInteractiveLeave}
          className="pat-bubble-pop pointer-events-auto mb-1.5 w-[328px] rounded-2xl border-2 border-slate-800/90 bg-white/95 text-slate-800 shadow-[0_14px_34px_rgba(15,23,42,0.28)] backdrop-blur-md overflow-hidden"
        >
          {/* Compact Top Header */}
          <div className="flex items-center justify-between bg-slate-900 px-3.5 py-2 text-white">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-indigo-500 text-[11px] font-bold">
                派
              </span>
              <span className="truncate text-xs font-bold">
                {petState.problem
                  ? `${petState.problem.id} · ${petState.problem.score}分`
                  : "小派 PAT 桌宠"}
              </span>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPanelTab("timer")}
                className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                  panelTab === "timer"
                    ? "bg-indigo-600 text-white"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                分段计时
              </button>
              <button
                type="button"
                onClick={() => setPanelTab("flashcard")}
                className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                  panelTab === "flashcard"
                    ? "bg-indigo-600 text-white"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                词卡
              </button>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="ml-0.5 rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
                title="收起气泡"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {panelTab === "timer" ? (
            <div className="p-3 space-y-2.5">
              {/* Problem Context Banner */}
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span className="truncate font-medium text-slate-700 max-w-[210px]">
                  {petState.problem
                    ? `${petState.problem.id} ${petState.problem.title}`
                    : "自由计时模式（进入题目自动提醒）"}
                </span>
                <span className="font-mono font-semibold text-slate-600 tabular-nums">
                  总 {formatClock(totalSec)} / {Math.round(totalBudget / 60)}m
                </span>
              </div>

              {/* Three Separated Phase Rows: Reading / Analysis / Coding */}
              {(["reading", "analysis", "coding"] as const).map((phaseKey) => {
                const meta = PHASE_META[phaseKey];
                const sec =
                  phaseKey === "reading"
                    ? petState.readingSec
                    : phaseKey === "analysis"
                    ? petState.analysisSec
                    : petState.codingSec;
                const budget =
                  phaseKey === "reading"
                    ? petState.readingBudgetSec
                    : phaseKey === "analysis"
                    ? petState.analysisBudgetSec
                    : petState.codingBudgetSec;
                const isActive = petState.phase === phaseKey;
                const isRunningThis = isActive && petState.running;
                const pct = Math.min(100, Math.round((sec / Math.max(1, budget)) * 100));
                const over = sec > budget;

                return (
                  <button
                    key={phaseKey}
                    type="button"
                    onClick={() => {
                      if (isRunningThis) {
                        onCommand({ type: "toggle_pause" });
                      } else {
                        startPhase(phaseKey);
                      }
                    }}
                    className={`w-full rounded-xl border p-2.5 text-left transition-all cursor-pointer ${
                      isActive
                        ? `${meta.bg} ring-2 ${meta.ring} shadow-xs`
                        : "border-slate-200 bg-slate-50/70 hover:bg-slate-100/80"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {meta.icon}
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className={`text-xs font-bold ${isActive ? meta.color : "text-slate-800"}`}>
                              {meta.label}
                            </span>
                            {isRunningThis && (
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-white/90 px-1.5 py-0.2 text-[10px] font-bold text-indigo-600 shadow-2xs">
                                <span className="h-1.5 w-1.5 rounded-full bg-indigo-500 animate-pulse" />
                                计时中
                              </span>
                            )}
                          </div>
                          <div className="text-[10.5px] text-slate-500 truncate">
                            {meta.desc}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div
                          className={`font-mono text-sm font-bold tabular-nums ${
                            over
                              ? "text-rose-600"
                              : isActive
                              ? meta.color
                              : "text-slate-800"
                          }`}
                        >
                          {formatClock(sec)}
                        </div>
                        <div className="text-[10px] text-slate-400 tabular-nums">
                          建议 {Math.round(budget / 60)}m
                        </div>
                      </div>
                    </div>

                    {/* Slim Progress Bar */}
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          over ? "bg-rose-500" : meta.bar
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </button>
                );
              })}

              {/* Quick Controls Row */}
              <div className="flex items-center justify-between gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    if (petState.phase === "idle") {
                      startPhase("reading");
                    } else {
                      onCommand({ type: "toggle_pause" });
                    }
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 cursor-pointer"
                >
                  {petState.running ? (
                    <>
                      <Pause className="h-3.5 w-3.5" /> 暂停当前阶段
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" />{" "}
                      {petState.phase === "idle"
                        ? "开始阅读计时"
                        : `继续${PHASE_META[petState.phase].short}`}
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onCommand({ type: "reset_phase", phase: "all" })}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                  title="清零本题阅读/审题/编码计时"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> 重置
                </button>
              </div>
            </div>
          ) : (
            /* Quick Mini Flashcard Tab */
            <div className="p-3.5 space-y-2.5">
              {currentWord ? (
                <>
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>待记 PAT 核心词 ({localWords.length})</span>
                    <span className="font-mono">考频 {currentWord.corpusCount}次</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-lg font-bold text-indigo-700">
                      {currentWord.word}
                    </span>
                    <SpeakButton
                      text={currentWord.word}
                      idKey={`pet_fc_${currentWord.word}`}
                      size="xs"
                    />
                  </div>
                  {revealed ? (
                    <div className="rounded-xl bg-indigo-50/80 border border-indigo-100 p-2.5 text-xs text-slate-700 leading-relaxed">
                      <strong className="text-indigo-900">{currentWord.meaningZh}</strong>
                      <div className="mt-0.5 text-[11px] text-slate-600">
                        {currentWord.examTip}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-slate-200 p-2.5 text-xs text-slate-400 text-center">
                      先在心里默想含义，再点击「看释义」
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setRevealed((r) => !r)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <Eye className="h-3 w-3" /> {revealed ? "隐藏" : "看释义"}
                    </button>
                    <button
                      type="button"
                      onClick={markWordMastered}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-500 cursor-pointer"
                    >
                      <Check className="h-3 w-3" /> 记熟了
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setWordIdx((i) => i + 1);
                        setRevealed(false);
                      }}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-100 cursor-pointer"
                    >
                      下一词 &rarr;
                    </button>
                  </div>
                </>
              ) : (
                <div className="py-6 text-center text-xs font-semibold text-emerald-600">
                  全部 59 个 PAT 考纲核心词已掌握！
                </div>
              )}
            </div>
          )}

          {/* Footer Utility Strip */}
          <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/90 px-3 py-1.5 text-[11px] text-slate-500">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={toggleMute}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-slate-200/70 text-slate-600 cursor-pointer"
                title={muted ? "开启桌宠提示音" : "静音桌宠提示音"}
              >
                {muted ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
                <span>{muted ? "静音" : "音效"}</span>
              </button>
              {mode === "os-hud" && (
                <button
                  type="button"
                  onClick={() => onCommand({ type: "focus_main" })}
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-slate-200/70 text-slate-600 cursor-pointer"
                >
                  <ExternalLink className="h-3 w-3" /> 主窗口
                </button>
              )}
            </div>

            {mode === "in-app" && onToggleHud ? (
              <button
                type="button"
                onClick={() => {
                  setExpanded(false);
                  onToggleHud();
                }}
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                title="弹出为全桌面透明置顶桌宠（可在浏览器/VSCode刷题时伴随）"
              >
                <Pin className="h-3 w-3" /> 弹出桌面置顶
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onCommand({ type: "dock_back" })}
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold text-indigo-600 hover:bg-indigo-50 cursor-pointer"
              >
                <Minimize2 className="h-3 w-3" /> 收回主窗口
              </button>
            )}
          </div>
        </div>
      )}

      {/* 2. AUTO-PROMPT COMIC SPEECH BUBBLE (Fires automatically when navigating into a problem page!) */}
      {showAutoPromptBubble && petState.problem && (
        <div
          onMouseEnter={onInteractiveEnter}
          onMouseLeave={onInteractiveLeave}
          className="pat-bubble-pop pointer-events-auto mb-1.5 w-[286px] rounded-2xl border-2 border-slate-800 bg-white/97 p-3 text-slate-800 shadow-[0_12px_28px_rgba(15,23,42,0.22)]"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="rounded-md bg-indigo-600 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                  {petState.problem.id}
                </span>
                <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                  {petState.problem.score}分
                </span>
                <span className="truncate text-xs font-bold text-slate-900">
                  {petState.problem.title}
                </span>
              </div>
              <p className="mt-1 text-xs font-medium text-slate-700 leading-snug">
                来到新题啦！要开始分阶段计时吗？
              </p>
              {totalSec > 0 && (
                <p className="mt-0.5 text-[10.5px] text-slate-500 font-mono">
                  已有累计: 读 {formatClock(petState.readingSec)} · 审{" "}
                  {formatClock(petState.analysisSec)} · 码 {formatClock(petState.codingSec)}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onCommand({ type: "dismiss_prompt" })}
              className="rounded-md p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              title="先不计时"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-2.5 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              data-pat-start-reading="true"
              onClick={() => startPhase("reading")}
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-sky-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-sky-500 shadow-xs cursor-pointer"
            >
              <BookOpen className="h-3.5 w-3.5" />
              开始阅读 ({Math.round(petState.readingBudgetSec / 60)}m)
            </button>
            <button
              type="button"
              onClick={() => startPhase("analysis")}
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-violet-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-violet-500 shadow-xs cursor-pointer"
            >
              <Brain className="h-3.5 w-3.5" />
              直接审题 ({Math.round(petState.analysisBudgetSec / 60)}m)
            </button>
          </div>

          <div className="mt-1.5 flex items-center justify-between text-[11px]">
            <button
              type="button"
              onClick={() => startPhase("coding")}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 font-semibold text-emerald-700 hover:bg-emerald-50 cursor-pointer"
            >
              <Code2 className="h-3 w-3" /> 直接编码计时
            </button>
            <button
              type="button"
              onClick={() => onCommand({ type: "dismiss_prompt" })}
              className="rounded-lg px-2 py-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
            >
              暂不计时
            </button>
          </div>
        </div>
      )}

      {/* 3. AC CELEBRATION BUBBLE */}
      {showCelebrationBubble && (
        <div
          onMouseEnter={onInteractiveEnter}
          onMouseLeave={onInteractiveLeave}
          className="pat-bubble-pop pointer-events-auto mb-1.5 max-w-[270px] rounded-2xl border-2 border-emerald-600 bg-emerald-50/95 px-3.5 py-2.5 text-emerald-950 shadow-lg"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700">
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              <span>AC 战报已记录！</span>
            </div>
            <button
              type="button"
              onClick={() => onCommand({ type: "clear_celebration" })}
              className="text-emerald-600 hover:text-emerald-900 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="mt-1 text-[11.5px] leading-snug text-emerald-900">
            {petState.celebrationMsg}
          </p>
        </div>
      )}

      {/* 4. COMPACT LIVE PHASE PILL (When actively timing & main bubble is collapsed) */}
      {showCompactLivePill && (
        <div
          onMouseEnter={onInteractiveEnter}
          onMouseLeave={onInteractiveLeave}
          className={`pat-bubble-pop pointer-events-auto mb-1 flex items-center gap-1.5 rounded-full border-2 px-2.5 py-1 shadow-md backdrop-blur-md ${
            isOvertime
              ? "border-rose-500 bg-rose-50/95 text-rose-800"
              : activePhase === "reading"
              ? "border-sky-600 bg-white/95 text-sky-900"
              : activePhase === "analysis"
              ? "border-violet-600 bg-white/95 text-violet-900"
              : activePhase === "coding"
              ? "border-emerald-600 bg-white/95 text-emerald-900"
              : "border-slate-700 bg-white/95 text-slate-800"
          }`}
        >
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="flex items-center gap-1.5 cursor-pointer"
            title="点击展开阅读/审题/编码分段明细"
          >
            {activePhase !== "idle" ? (
              PHASE_META[activePhase].icon
            ) : (
              <Timer className="h-3.5 w-3.5 text-slate-600" />
            )}
            <span className="text-[11px] font-bold">
              {activePhase !== "idle" ? PHASE_META[activePhase].short : "已暂停"}
            </span>
            <span className="font-mono text-xs font-extrabold tabular-nums">
              {activePhase !== "idle"
                ? formatClock(activePhaseSec)
                : formatClock(totalSec)}
            </span>
          </button>

          {/* One-click phase advance right on the pill */}
          {activePhase === "reading" && (
            <button
              type="button"
              onClick={() => startPhase("analysis")}
              className="inline-flex items-center gap-0.5 rounded-full bg-violet-600 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-violet-500 cursor-pointer"
              title="读懂英文题面了 → 切入审题时间"
            >
              转审题 <ArrowRight className="h-2.5 w-2.5" />
            </button>
          )}
          {activePhase === "analysis" && (
            <button
              type="button"
              onClick={() => startPhase("coding")}
              className="inline-flex items-center gap-0.5 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-emerald-500 cursor-pointer"
              title="思路清晰了 → 切入编码调试"
            >
              转编码 <ArrowRight className="h-2.5 w-2.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              activePhase === "idle"
                ? startPhase("reading")
                : onCommand({ type: "toggle_pause" })
            }
            className="rounded-full bg-slate-900/10 p-1 hover:bg-slate-900/20 cursor-pointer"
            title={petState.running ? "暂停" : "继续"}
          >
            {petState.running ? (
              <Pause className="h-2.5 w-2.5" />
            ) : (
              <Play className="h-2.5 w-2.5" />
            )}
          </button>
        </div>
      )}

      {/* Comic Thought Bubble Trailing Dots (just like dsh-whale-widget!) */}
      {(showExpandedCard || showAutoPromptBubble || showCelebrationBubble || showCompactLivePill) && (
        <div className={`pointer-events-none flex flex-col gap-0.5 mb-0.5 ${tailAlignClass}`}>
          <span className="h-2.5 w-2.5 rounded-full border-2 border-slate-800 bg-white shadow-2xs" />
          <span className="ml-1.5 h-1.5 w-1.5 rounded-full border border-slate-800 bg-white" />
        </div>
      )}

      {/* 5. THE CHIBI DESKTOP PET AVATAR (Draggable + Q-Elastic Squish + Edge Flip) */}
      <div
        onMouseEnter={onInteractiveEnter}
        onMouseLeave={onInteractiveLeave}
        className="pointer-events-auto relative group"
      >
        <button
          type="button"
          data-pat-pet-avatar="true"
          data-pressed={pressed ? "true" : "false"}
          onClick={handleAvatarClick}
          onPointerDown={handleAvatarPointerDown}
          onPointerMove={handleAvatarPointerMove}
          onPointerUp={handleAvatarPointerUp}
          onContextMenu={(e) => {
            e.preventDefault();
            setExpanded((v) => !v);
          }}
          className={`pat-pet-squish relative block rounded-full focus:outline-none cursor-grab active:cursor-grabbing ${
            mood === "prompt" || mood === "celebrate" ? "pat-pet-hop" : "pat-pet-float"
          }`}
          title="点击展开/收起小派分段计时 · 按住可拖动位置"
        >
          <PatChibiSvg
            mood={mood}
            flipped={mode === "in-app" && dockSide === "left" && !dragPos}
          />
          {/* Subtle hover quick-expand hint */}
          {!expanded && !showAutoPromptBubble && !showCompactLivePill && (
            <span className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-slate-900/90 px-2 py-0.5 text-[10px] font-semibold text-white opacity-0 shadow-sm transition-opacity group-hover:opacity-100">
              点我计时 · 可拖拽
            </span>
          )}
        </button>

        {/* Tiny floating expand/pop-out button on hover when idle */}
        {mode === "os-hud" && !expanded && (
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="absolute -left-2 bottom-1 rounded-full border border-slate-700 bg-slate-900/90 p-1 text-slate-200 opacity-0 shadow-md transition-opacity group-hover:opacity-100 hover:bg-indigo-600 cursor-pointer"
            title="展开分段计时面板"
          >
            <Maximize2 className="h-3 w-3" />
          </button>
        )}
      </div>
    </div>
  );
};
