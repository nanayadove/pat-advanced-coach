import React, { useEffect, useState } from "react";
import { Check, Eye, Pause, Play, RotateCcw, X } from "lucide-react";
import type { BootstrapPayload, LexiconWord } from "../types";
import { SpeakButton } from "./DictionaryPlugin";

export const FloatingHudApp: React.FC = () => {
  const [totalSec, setTotalSec] = useState(35 * 60);
  const [remainSec, setRemainSec] = useState(35 * 60);
  const [running, setRunning] = useState(false);
  const [words, setWords] = useState<LexiconWord[]>([]);
  const [wordIdx, setWordIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);

  const loadWords = async () => {
    const boot: BootstrapPayload = await window.patCoach.bootstrap();
    const mastered = new Set(boot.userState.masteredWords || []);
    const pool: LexiconWord[] = [];
    for (const mod of boot.englishAnalysis.lexiconModules) {
      for (const w of mod.words) {
        if (!mastered.has(w.word)) pool.push({ ...w, moduleName: mod.module });
      }
    }
    setWords(pool);
  };

  useEffect(() => {
    loadWords();
  }, []);

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      setRemainSec((s) => {
        if (s <= 1) {
          setRunning(false);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [running]);

  const fmtTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  const currentWord = words.length > 0 ? words[wordIdx % words.length] : null;

  const markCurrentWord = async () => {
    if (!currentWord) return;
    await window.patCoach.updateProgress({ toggleWord: currentWord.word });
    setRevealed(false);
    await loadWords();
  };

  return (
    <div className="h-screen w-screen select-none overflow-hidden bg-slate-950 text-slate-100 flex flex-col border border-slate-800">
      {/* Draggable Mini Titlebar */}
      <div className="app-drag flex items-center justify-between bg-slate-900/90 px-3.5 py-2 border-b border-slate-800">
        <span className="text-xs font-semibold tracking-tight text-indigo-300">
          PAT 考场限时 &amp; 闪卡浮窗
        </span>
        <button
          type="button"
          onClick={() => window.patCoach.toggleHud()}
          className="app-no-drag rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Countdown Section */}
      <div className="px-4 py-3 border-b border-slate-800/90 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <select
            onChange={(e) => {
              const sec = Number(e.target.value) * 60;
              setRunning(false);
              setTotalSec(sec);
              setRemainSec(sec);
            }}
            defaultValue="35"
            className="rounded-lg bg-slate-900 border border-slate-700 px-2 py-1 text-xs text-slate-200 focus:outline-none"
          >
            <option value="18">20分送分题 (18m)</option>
            <option value="35">25分中坚题 (35m)</option>
            <option value="50">30分压轴题 (50m)</option>
            <option value="15">开场通读4题 (15m)</option>
            <option value="180">3小时整卷模考 (180m)</option>
          </select>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setRunning((r) => !r)}
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-indigo-500 cursor-pointer"
            >
              {running ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
              {running ? "暂停" : "计时"}
            </button>
            <button
              type="button"
              onClick={() => {
                setRunning(false);
                setRemainSec(totalSec);
              }}
              className="rounded-lg bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700 cursor-pointer"
              title="重置计时"
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          </div>
        </div>

        <div
          className={`text-center font-mono text-3xl font-bold tabular-nums tracking-tight ${
            remainSec <= 180 ? "text-rose-400" : "text-emerald-400"
          }`}
        >
          {fmtTime(remainSec)}
        </div>
      </div>

      {/* Mini Flashcard Section */}
      <div className="flex-1 px-4 py-3 flex flex-col justify-between">
        {currentWord ? (
          <>
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>未掌握高频词 ({words.length})</span>
                <span>出现 {currentWord.corpusCount} 次</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="font-mono text-lg font-bold text-indigo-300">
                  {currentWord.word}
                </div>
                <SpeakButton
                  text={currentWord.word}
                  idKey={`hud_${currentWord.word}`}
                  size="xs"
                />
              </div>
              {revealed ? (
                <div className="text-xs text-slate-200 leading-snug line-clamp-2">
                  <strong>{currentWord.meaningZh}</strong> · {currentWord.examTip}
                </div>
              ) : (
                <div className="text-xs text-slate-500">点击下方「看释义」检验记忆</div>
              )}
            </div>

            <div className="flex items-center justify-between gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => setRevealed((r) => !r)}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-700 cursor-pointer"
              >
                <Eye className="h-3 w-3" /> 看释义
              </button>
              <button
                type="button"
                onClick={markCurrentWord}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600/90 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-500 cursor-pointer"
              >
                <Check className="h-3 w-3" /> 记熟
              </button>
              <button
                type="button"
                onClick={() => {
                  setWordIdx((i) => i + 1);
                  setRevealed(false);
                }}
                className="rounded-lg bg-slate-800 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-700 cursor-pointer"
              >
                换一词 &rarr;
              </button>
            </div>
          </>
        ) : (
          <div className="my-auto text-center text-xs text-emerald-400 font-medium">
            全部 PAT 核心高频词均已掌握！
          </div>
        )}
      </div>
    </div>
  );
};
