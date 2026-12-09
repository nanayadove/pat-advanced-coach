import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BookMarked,
  BookOpen,
  Code2,
  Compass,
  Flame,
  Pin,
  TerminalSquare,
  TrendingUp,
} from "lucide-react";
import type {
  BootstrapPayload,
  LexiconWord,
  PetCommand,
  PetStateSnapshot,
} from "./types";
import { TodayMissionView } from "./components/TodayMissionView";
import { SandboxView } from "./components/SandboxView";
import { VocabularyView } from "./components/VocabularyView";
import { RoadmapView } from "./components/RoadmapView";
import { FloatingHudApp } from "./components/FloatingHudApp";
import {
  formatClock,
  getPhaseBudgetsByScore,
  PatPetWidget,
} from "./components/PatPetWidget";
import {
  DictionaryDrawer,
  SelectionDictionaryOverlay,
} from "./components/DictionaryPlugin";

type NavKey = "today" | "sandbox" | "vocab" | "roadmap";

declare global {
  interface Window {
    __patSwitchView?: (tab: NavKey, pid?: string) => void;
    __patOpenDictionary?: (word?: string) => void;
  }
}

const INITIAL_PET_STATE: PetStateSnapshot = {
  problem: null,
  inProblemPage: false,
  phase: "idle",
  running: false,
  readingSec: 0,
  analysisSec: 0,
  codingSec: 0,
  readingBudgetSec: 300,
  analysisBudgetSec: 480,
  codingBudgetSec: 1320,
  promptOpen: false,
  celebrationMsg: null,
  hudPoppedOut: false,
};

export const App: React.FC = () => {
  const isHudRoute = window.location.hash === "#hud";
  const [data, setData] = useState<BootstrapPayload | null>(null);
  const [activeTab, setActiveTab] = useState<NavKey>("today");
  const [selectedPid, setSelectedPid] = useState<string>("1001");
  const [toast, setToast] = useState<string | null>(null);
  const [dictOpen, setDictOpen] = useState<boolean>(false);
  const [dictQuery, setDictQuery] = useState<string>("contiguous");
  const [petState, setPetState] = useState<PetStateSnapshot>(INITIAL_PET_STATE);

  const petStateRef = useRef<PetStateSnapshot>(petState);
  petStateRef.current = petState;
  const dataRef = useRef<BootstrapPayload | null>(data);
  dataRef.current = data;
  const lastEnteredKeyRef = useRef<string>("");

  const notify = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  const openDictionary = useCallback((word?: string) => {
    if (word && word.trim()) setDictQuery(word.trim());
    setDictOpen(true);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(t);
  }, [toast]);

  const loadBootstrap = useCallback(async () => {
    const boot = await window.patCoach.bootstrap();
    setData(boot);
    const firstUnsolved = boot.todayMission.problems.find((p) => !p.isSolved);
    if (firstUnsolved) setSelectedPid(firstUnsolved.id);
  }, []);

  useEffect(() => {
    if (!isHudRoute) {
      loadBootstrap();
      window.patCoach.getHudStatus().then(({ open }) => {
        setPetState((prev) => ({ ...prev, hudPoppedOut: open }));
      });
    }
  }, [isHudRoute, loadBootstrap]);

  const handleRefresh = useCallback((partial: Partial<BootstrapPayload>) => {
    setData((prev) => (prev ? { ...prev, ...partial } : prev));
  }, []);

  // Persist current problem's separated reading/analysis/coding timing
  const persistTiming = useCallback(
    async (
      pid: string | undefined,
      readingSec: number,
      analysisSec: number,
      codingSec: number
    ) => {
      if (!pid) return;
      if (readingSec === 0 && analysisSec === 0 && codingSec === 0) return;
      try {
        const next = await window.patCoach.updateProgress({
          problemId: pid,
          timing: { readingSec, analysisSec, codingSec },
        });
        handleRefresh(next);
      } catch {
        // ignore transient save error
      }
    },
    [handleRefresh]
  );

  // Auto-detect whenever user navigates into a problem page or switches problem in Sandbox!
  useEffect(() => {
    if (isHudRoute || !data) return;

    if (activeTab !== "sandbox") {
      // Leaving problem page: pause & persist active timing cleanly
      lastEnteredKeyRef.current = "";
      const cur = petStateRef.current;
      if (cur.running && cur.problem) {
        persistTiming(
          cur.problem.id,
          cur.readingSec,
          cur.analysisSec,
          cur.codingSec
        );
      }
      setPetState((prev) => ({
        ...prev,
        inProblemPage: false,
        running: false,
        promptOpen: false,
      }));
      return;
    }

    const enterKey = `sandbox:${selectedPid}`;
    if (lastEnteredKeyRef.current === enterKey) return;

    // Save previous problem's unsaved timing before loading the new problem
    const prevPet = petStateRef.current;
    if (prevPet.problem && prevPet.problem.id !== selectedPid) {
      persistTiming(
        prevPet.problem.id,
        prevPet.readingSec,
        prevPet.analysisSec,
        prevPet.codingSec
      );
    }

    lastEnteredKeyRef.current = enterKey;
    const summary = data.problems.find((x) => x.id === selectedPid);
    if (!summary) return;

    const savedTiming = data.userState.problemRecords?.[selectedPid]?.timing;
    const budgets = getPhaseBudgetsByScore(summary.score);

    setPetState((prev) => ({
      ...prev,
      problem: {
        id: summary.id,
        title: summary.title,
        score: summary.score,
        primaryCategory: summary.primaryCategory,
        wordCount: summary.wordCount,
        isSolved: data.userState.problemRecords?.[selectedPid]?.status === "ac_python",
      },
      inProblemPage: true,
      phase: "idle",
      running: false,
      readingSec: savedTiming?.readingSec || 0,
      analysisSec: savedTiming?.analysisSec || 0,
      codingSec: savedTiming?.codingSec || 0,
      ...budgets,
      // Automatically ask user whether to start reading / analysis timing!
      promptOpen: true,
    }));
  }, [activeTab, data, isHudRoute, persistTiming, selectedPid]);

  // Authoritative 1-second timer tick (separately accumulates Reading / Analysis / Coding)
  useEffect(() => {
    if (isHudRoute || !petState.running || petState.phase === "idle") return;
    let tickCount = 0;
    const t = setInterval(() => {
      tickCount += 1;
      setPetState((prev) => {
        if (!prev.running || prev.phase === "idle") return prev;
        const next: PetStateSnapshot = {
          ...prev,
          readingSec:
            prev.phase === "reading" ? prev.readingSec + 1 : prev.readingSec,
          analysisSec:
            prev.phase === "analysis" ? prev.analysisSec + 1 : prev.analysisSec,
          codingSec:
            prev.phase === "coding" ? prev.codingSec + 1 : prev.codingSec,
        };
        if (tickCount % 15 === 0 && next.problem) {
          persistTiming(
            next.problem.id,
            next.readingSec,
            next.analysisSec,
            next.codingSec
          );
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [isHudRoute, persistTiming, petState.phase, petState.running]);

  // Unified command handler (called by both in-app Pet & popped-out OS transparent Pet!)
  const handlePetCommand = useCallback(
    (cmd: PetCommand) => {
      const cur = petStateRef.current;
      if (cmd.type === "start_phase") {
        if (cur.problem) {
          persistTiming(
            cur.problem.id,
            cur.readingSec,
            cur.analysisSec,
            cur.codingSec
          );
        }
        setPetState((prev) => ({
          ...prev,
          phase: cmd.phase,
          running: true,
          promptOpen: false,
          celebrationMsg: null,
        }));
      } else if (cmd.type === "toggle_pause") {
        if (cur.running && cur.problem) {
          persistTiming(
            cur.problem.id,
            cur.readingSec,
            cur.analysisSec,
            cur.codingSec
          );
        }
        setPetState((prev) => ({
          ...prev,
          running: prev.phase === "idle" ? false : !prev.running,
          promptOpen: false,
        }));
      } else if (cmd.type === "reset_phase") {
        const target = cmd.phase || "all";
        const nextReading =
          target === "all" || target === "reading" ? 0 : cur.readingSec;
        const nextAnalysis =
          target === "all" || target === "analysis" ? 0 : cur.analysisSec;
        const nextCoding =
          target === "all" || target === "coding" ? 0 : cur.codingSec;
        if (cur.problem) {
          window.patCoach
            .updateProgress({
              problemId: cur.problem.id,
              timing: {
                readingSec: nextReading,
                analysisSec: nextAnalysis,
                codingSec: nextCoding,
              },
            })
            .then((res) => handleRefresh(res))
            .catch(() => {});
        }
        setPetState((prev) => ({
          ...prev,
          running: false,
          phase: target === "all" ? "idle" : prev.phase,
          readingSec: nextReading,
          analysisSec: nextAnalysis,
          codingSec: nextCoding,
        }));
      } else if (cmd.type === "dismiss_prompt") {
        setPetState((prev) => ({ ...prev, promptOpen: false }));
      } else if (cmd.type === "clear_celebration") {
        setPetState((prev) => ({ ...prev, celebrationMsg: null }));
      }
    },
    [handleRefresh, persistTiming]
  );

  // Sync petState -> main process -> OS transparent HUD window
  useEffect(() => {
    if (isHudRoute) return;
    window.patCoach.pushPetState(petState).catch(() => {});
  }, [isHudRoute, petState]);

  // Listen to OS transparent HUD open/close & remote commands
  useEffect(() => {
    if (isHudRoute) return;
    const unsubCmd = window.patCoach.onPetCommand((cmd) => {
      handlePetCommand(cmd);
    });
    const unsubHud = window.patCoach.onHudStatusChanged(({ open }) => {
      setPetState((prev) => ({ ...prev, hudPoppedOut: open }));
    });
    return () => {
      unsubCmd();
      unsubHud();
    };
  }, [handlePetCommand, isHudRoute]);

  const handleProblemAc = useCallback(
    (pid: string) => {
      const cur = petStateRef.current;
      if (cur.problem?.id === pid) {
        const total = cur.readingSec + cur.analysisSec + cur.codingSec;
        persistTiming(pid, cur.readingSec, cur.analysisSec, cur.codingSec);
        const msg =
          total > 0
            ? `${pid} 已 AC！阅读 ${formatClock(cur.readingSec)} · 审题 ${formatClock(
                cur.analysisSec
              )} · 编码 ${formatClock(cur.codingSec)}（共 ${formatClock(total)}）`
            : `${pid} 已 AC！干得漂亮，继续向冬考 90+ 挺进！`;
        setPetState((prev) => ({
          ...prev,
          running: false,
          promptOpen: false,
          celebrationMsg: msg,
        }));
      }
    },
    [persistTiming]
  );

  useEffect(() => {
    window.__patSwitchView = (tab: NavKey, pid?: string) => {
      if (pid) setSelectedPid(pid);
      setActiveTab(tab);
    };
    window.__patOpenDictionary = (word?: string) => {
      openDictionary(word);
    };
    return () => {
      delete window.__patSwitchView;
      delete window.__patOpenDictionary;
    };
  }, [openDictionary]);

  // Global shortcut Ctrl+D to toggle Dictionary & Neural Voice Plugin Drawer
  useEffect(() => {
    if (isHudRoute) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d") {
        e.preventDefault();
        const sel = window.getSelection()?.toString().trim();
        if (sel && sel.length >= 2 && sel.length <= 40) {
          setDictQuery(sel);
          setDictOpen(true);
        } else {
          setDictOpen((o) => !o);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isHudRoute]);

  const unmasteredWords = useMemo<LexiconWord[]>(() => {
    if (!data) return [];
    const mastered = new Set(data.userState.masteredWords || []);
    const pool: LexiconWord[] = [];
    for (const mod of data.englishAnalysis.lexiconModules) {
      for (const w of mod.words) {
        if (!mastered.has(w.word)) pool.push({ ...w, moduleName: mod.module });
      }
    }
    return pool;
  }, [data]);

  if (isHudRoute) {
    return <FloatingHudApp />;
  }

  if (!data) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-slate-950 text-slate-300 text-sm">
        正在初始化 PAT 甲级冲刺教练引擎...
      </div>
    );
  }

  const openProblemInSandbox = (pid: string) => {
    setSelectedPid(pid);
    setActiveTab("sandbox");
  };

  const { adaptivePlan: plan, todayMission: mission } = data;
  const bookmarkCount = (data.userState.bookmarkedWords || []).length;

  const navItems: {
    key: NavKey;
    label: string;
    badge?: string;
    icon: React.ReactNode;
  }[] = [
    {
      key: "today",
      label: "今日闯关",
      badge: `第${mission.batchIndex}关`,
      icon: <Flame className="h-4 w-4" />,
    },
    {
      key: "sandbox",
      label: "Python 3 沙箱",
      badge: `${plan.acCount}/179`,
      icon: <Code2 className="h-4 w-4" />,
    },
    {
      key: "vocab",
      label: "英语高频词卡",
      badge: `${plan.masteredWordsCount}/${plan.totalCoreWords}`,
      icon: <BookOpen className="h-4 w-4" />,
    },
    {
      key: "roadmap",
      label: "全程路线与设置",
      icon: <Compass className="h-4 w-4" />,
    },
  ];

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-950 select-none">
      {/* Native Frameless Windows Titlebar (38px height matching titleBarOverlay) */}
      <header className="app-drag flex h-[38px] shrink-0 items-center justify-between border-b border-slate-800/90 bg-slate-900 pl-4 pr-38 text-xs text-slate-300">
        <div className="flex items-center gap-2.5">
          <div className="flex h-5 w-5 items-center justify-center rounded-md bg-indigo-600 text-white">
            <TerminalSquare className="h-3.5 w-3.5" />
          </div>
          <span className="font-semibold tracking-tight text-slate-100">
            PAT 甲级冲刺教练
          </span>
          <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10.5px] text-indigo-300">
            Electron · React 19 · 小派桌宠
          </span>
        </div>

        <div className="app-no-drag flex items-center gap-2.5">
          <div className="hidden sm:flex items-center gap-1.5 text-[11.5px] text-slate-400 mr-1">
            <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
            <span>冬考倒计时</span>
            <strong className="tabular-nums text-white">{plan.daysLeft}天</strong>
            <span className="mx-1 text-slate-700">|</span>
            <span>预期得分</span>
            <strong className="tabular-nums text-emerald-400">
              {plan.currentPredictedScore} &rarr; {plan.examDayPredictedScore} 分
            </strong>
          </div>

          <button
            type="button"
            onClick={() => setDictOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600/90 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-500 transition-colors cursor-pointer"
            title="打开 PAT 智能词典与神经网络语音设置 (Ctrl+D)"
          >
            <BookMarked className="h-3 w-3" />
            <span>词典与语音 (Ctrl+D)</span>
            {bookmarkCount > 0 && (
              <span className="rounded bg-indigo-800 px-1 font-mono text-[10px]">
                {bookmarkCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => window.patCoach.toggleHud()}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
              petState.hudPoppedOut
                ? "bg-emerald-600 text-white hover:bg-emerald-500"
                : "bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white"
            }`}
            title="把小派桌宠弹出为全桌面透明置顶挂件，或收回窗口内"
          >
            <Pin className="h-3 w-3" />{" "}
            {petState.hudPoppedOut ? "收回桌宠" : "桌宠桌面置顶"}
          </button>
        </div>
      </header>

      {/* Body: Left Studio Rail + Main Content */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left Navigation Sidebar */}
        <aside className="flex w-56 shrink-0 flex-col justify-between border-r border-slate-800/80 bg-slate-900 px-3 py-4 text-slate-300">
          <div className="space-y-4">
            {/* Compact Status Card */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>目标考试 ({plan.examDate})</span>
                <span className="font-mono font-semibold text-indigo-400">
                  {plan.daysLeft}d
                </span>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-slate-400">考场预期</span>
                <span className="font-mono text-base font-bold text-emerald-400">
                  {plan.currentPredictedScore} &rarr; {plan.examDayPredictedScore} 分
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-emerald-400"
                  style={{
                    width: `${Math.min(100, plan.examDayPredictedScore)}%`,
                  }}
                />
              </div>
              <div className="flex justify-between text-[11px] text-slate-500 pt-0.5">
                <span>已AC {plan.acCount} 题</span>
                <span>
                  核心词 {plan.masteredWordsCount}/{plan.totalCoreWords}
                </span>
              </div>
            </div>

            {/* Navigation Buttons */}
            <nav className="space-y-1">
              {navItems.map((item) => {
                const active = activeTab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setActiveTab(item.key)}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-xs font-semibold transition-all cursor-pointer ${
                      active
                        ? "bg-indigo-600 text-white shadow-sm"
                        : "text-slate-400 hover:bg-slate-800/80 hover:text-slate-100"
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      {item.icon}
                      {item.label}
                    </span>
                    {item.badge && (
                      <span
                        className={`rounded-md px-1.5 py-0.5 font-mono text-[10.5px] ${
                          active
                            ? "bg-indigo-500/60 text-white"
                            : "bg-slate-800 text-slate-400"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => setDictOpen(true)}
              className="flex w-full items-center justify-between rounded-xl border border-indigo-500/30 bg-indigo-950/40 px-3 py-2.5 text-xs font-semibold text-indigo-200 hover:bg-indigo-900/50 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <BookMarked className="h-3.5 w-3.5 text-indigo-400" />
                PAT 词典 &amp; 语音
              </span>
              <span className="font-mono text-[10px] text-indigo-300">
                Ctrl+D
              </span>
            </button>

            <div className="rounded-xl border border-slate-800/80 bg-slate-950/40 p-3 text-[11px] leading-relaxed text-slate-400">
              <div className="font-semibold text-slate-300">
                12月19日 23:59 报名截止
              </div>
              <div className="mt-0.5 text-slate-500">
                请提前完成 OMS 客户端双机位自检
              </div>
            </div>
          </div>
        </aside>

        {/* Main Workspace Surface */}
        <main className="relative min-w-0 flex-1 overflow-hidden bg-slate-50 text-slate-900 select-text">
          {activeTab === "today" && (
            <TodayMissionView
              data={data}
              onRefresh={handleRefresh}
              onOpenProblem={openProblemInSandbox}
              onOpenDictionary={openDictionary}
              onNotify={notify}
            />
          )}
          {activeTab === "sandbox" && (
            <SandboxView
              data={data}
              problemId={selectedPid}
              petState={petState}
              onSelectProblem={setSelectedPid}
              onBackToMission={() => setActiveTab("today")}
              onOpenDictionary={openDictionary}
              onProblemAc={handleProblemAc}
              onPromptPetTimer={() =>
                setPetState((prev) => ({ ...prev, promptOpen: true }))
              }
              onRefresh={handleRefresh}
              onNotify={notify}
            />
          )}
          {activeTab === "vocab" && (
            <VocabularyView
              data={data}
              onRefresh={handleRefresh}
              onOpenProblem={openProblemInSandbox}
              onOpenDictionary={openDictionary}
            />
          )}
          {activeTab === "roadmap" && (
            <RoadmapView
              data={data}
              onRefresh={handleRefresh}
              onOpenProblem={openProblemInSandbox}
              onNotify={notify}
            />
          )}

          {/* Global Inline Selection / Double-Click Dictionary Popover */}
          <SelectionDictionaryOverlay
            data={data}
            onRefresh={handleRefresh}
            onOpenFullDictionary={openDictionary}
            onOpenProblem={openProblemInSandbox}
          />

          {/* Global Slide-Over Dictionary & Neural Voice Drawer */}
          <DictionaryDrawer
            open={dictOpen}
            initialQuery={dictQuery}
            data={data}
            onClose={() => setDictOpen(false)}
            onRefresh={handleRefresh}
            onOpenProblem={openProblemInSandbox}
            onNotify={notify}
          />

          {/* DSH-style Desktop Pet Companion (hidden inside main window while popped out to OS desktop) */}
          {!petState.hudPoppedOut && (
            <PatPetWidget
              mode="in-app"
              petState={petState}
              wordsPool={unmasteredWords}
              onCommand={handlePetCommand}
              onToggleHud={() => window.patCoach.toggleHud()}
              onWordMastered={async (w) => {
                const next = await window.patCoach.updateProgress({
                  toggleWord: w,
                });
                handleRefresh(next);
              }}
            />
          )}

          {/* Floating Toast Notification */}
          {toast && (
            <div className="fixed bottom-5 left-62 z-50 rounded-xl border border-slate-800 bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-xl">
              {toast}
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
