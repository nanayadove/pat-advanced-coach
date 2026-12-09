import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Flame,
  Layers,
  Play,
  RotateCcw,
  Sparkles,
  Target,
  Timer,
  X,
} from "lucide-react";
import CodeMirror from "@uiw/react-codemirror";
import { python } from "@codemirror/lang-python";
import { oneDark } from "@codemirror/theme-one-dark";
import type { BootstrapPayload, ProblemSummary } from "../types";
import { SpeakButton } from "./DictionaryPlugin";
import { speakText, stopSpeech } from "../utils/ttsPlayer";

interface Props {
  data: BootstrapPayload;
  onRefresh: (next: Partial<BootstrapPayload>) => void;
  onOpenProblem: (pid: string) => void;
  onOpenDictionary: (word?: string) => void;
  onNotify: (msg: string) => void;
}

export const TodayMissionView: React.FC<Props> = ({
  data,
  onRefresh,
  onOpenProblem,
  onOpenDictionary,
  onNotify,
}) => {
  const { todayMission: m, adaptivePlan: plan } = data;
  const ttsSettings = data.userState.ttsSettings;
  const [wordModalOpen, setWordModalOpen] = useState(false);
  const [wordIdx, setWordIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [tplModalOpen, setTplModalOpen] = useState(false);
  const [checkinOpen, setCheckinOpen] = useState(false);
  const [ciHours, setCiHours] = useState(String(data.userState.dailyHours || 8));
  const [ciMock, setCiMock] = useState("");
  const [ciNote, setCiNote] = useState("");

  const step1Done = m.wordsDoneCount >= m.wordsTotalCount;
  const step2Done = m.templateConfirmed;
  const step3Done = m.problemsDoneCount >= m.problemsTotalCount;
  const doneSteps = (step1Done ? 1 : 0) + (step2Done ? 1 : 0) + (step3Done ? 1 : 0);
  const activeStep = !step1Done ? 1 : !step2Done ? 2 : 3;

  // Auto-pronounce current flashcard word/sentence when modal is open & autoSpeakFlashcard enabled
  useEffect(() => {
    if (!wordModalOpen) {
      stopSpeech();
      return;
    }
    if (ttsSettings?.autoSpeakFlashcard === false) return;
    if (wordIdx < m.words.length) {
      const w = m.words[wordIdx];
      speakText(w.word, `fc_auto_${w.word}`, {
        voice: ttsSettings?.voice,
        rate: ttsSettings?.rate,
      });
    } else if (m.sentence?.pattern) {
      const cleanSentence = m.sentence.pattern.split("/")[0].replace(/\.\.\./g, " ");
      speakText(cleanSentence, `fc_auto_sent`, {
        voice: ttsSettings?.voice,
        rate: ttsSettings?.rate,
      });
    }
  }, [wordModalOpen, wordIdx, m.words, m.sentence, ttsSettings?.autoSpeakFlashcard, ttsSettings?.voice, ttsSettings?.rate]);

  // Keyboard shortcuts inside flashcard sprint modal
  useEffect(() => {
    if (!wordModalOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === " ") {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (e.key === "ArrowRight") {
        setWordIdx((i) => Math.min(m.words.length, i + 1));
        setFlipped(false);
      } else if (e.key === "ArrowLeft") {
        setWordIdx((i) => Math.max(0, i - 1));
        setFlipped(false);
      } else if (e.key === "Escape") {
        setWordModalOpen(false);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [wordModalOpen, m.words.length]);

  const handleMarkWordAndNext = async (word: string, alreadyMastered: boolean) => {
    if (!alreadyMastered) {
      const res = await window.patCoach.updateProgress({ toggleWord: word });
      onRefresh(res);
    }
    if (wordIdx < m.words.length) {
      setWordIdx(wordIdx + 1);
      setFlipped(false);
    }
  };

  const handleConfirmTemplate = async () => {
    const res = await window.patCoach.confirmTemplate();
    onRefresh(res);
    setTplModalOpen(false);
    onNotify("已完成第 2 步模板确认，接下来按顺序挑战今日 4 道真题！");
  };

  const handleFinishDay = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await window.patCoach.completeMission({
      hours: Number(ciHours) || 8,
      mockScore: ciMock.trim(),
      note: ciNote.trim() || `完成第 ${m.batchIndex} 关学习打卡`,
    });
    onRefresh(res);
    setCheckinOpen(false);
    setCiMock("");
    setCiNote("");
    onNotify(`第 ${m.batchIndex} 关已圆满归档！系统已为你生成下一关的 6 个高频词与 4 道递进真题。`);
  };

  const pyStrategyBadge = (p: ProblemSummary) => {
    if (p.pythonStrategy === "advantage") {
      return (
        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
          Py3 降维优势
        </span>
      );
    }
    if (p.pythonStrategy === "tight_limit") {
      return (
        <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 ring-1 ring-inset ring-amber-600/20">
          &le;200ms 需平铺数组
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700 ring-1 ring-inset ring-indigo-600/20">
        快读稳过
      </span>
    );
  };

  return (
    <div className="h-full overflow-y-auto bg-slate-50/70 px-8 py-7">
      <div className="mx-auto max-w-4xl space-y-5">
        {/* Top Hero Progress Card */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-600 px-3 py-1 text-xs font-semibold text-white">
                  <Flame className="h-3.5 w-3.5" />第 {m.batchIndex} 关
                </span>
                <span className="text-xs font-medium text-slate-500">
                  距 {plan.examDate} 冬季考试还有{" "}
                  <strong className="tabular-nums text-slate-800">{plan.daysLeft}</strong> 天 ·
                  预期考分{" "}
                  <strong className="tabular-nums text-emerald-600">
                    {plan.currentPredictedScore} &rarr; {plan.examDayPredictedScore} 分
                  </strong>
                </span>
              </div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900">
                今天无需纠结课表，按顺序完成下面 3 步即可
              </h1>
              <p className="flex items-center gap-1.5 text-sm text-slate-600">
                <Target className="h-4 w-4 shrink-0 text-indigo-600" />
                <span>本关目标：{m.stageGoal}</span>
              </p>
            </div>

            <div className="min-w-[180px] rounded-xl bg-slate-50 px-4 py-3 ring-1 ring-slate-200/80">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>今日通关进度</span>
                <span className="tabular-nums font-semibold text-indigo-600">
                  {doneSteps} / 3 步
                </span>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                {[step1Done, step2Done, step3Done].map((done, idx) => (
                  <div
                    key={idx}
                    className={`h-2 rounded-full transition-colors ${
                      done
                        ? "bg-emerald-500"
                        : activeStep === idx + 1
                          ? "bg-indigo-500"
                          : "bg-slate-200"
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Step 1: 6 PAT Core English Words + 1 Fatal Sentence */}
        <div
          className={`rounded-2xl border bg-white p-5 transition-all ${
            activeStep === 1
              ? "border-indigo-500 ring-4 ring-indigo-500/10 shadow-sm"
              : "border-slate-200/90 shadow-xs"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-4">
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold ${
                  step1Done
                    ? "bg-emerald-500 text-white"
                    : activeStep === 1
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100 text-slate-600"
                }`}
              >
                {step1Done ? <Check className="h-5 w-5" /> : "01"}
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2.5">
                  <h2 className="text-base font-semibold text-slate-900">
                    认熟今天做题会碰到的 {m.wordsTotalCount} 个 PAT 英文高频词
                  </h2>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium tabular-nums text-slate-600">
                    已掌握 {m.wordsDoneCount} / {m.wordsTotalCount}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  {m.words.map((w) => (
                    <span
                      key={w.word}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-xs ${
                        w.isMastered
                          ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-500/20"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {w.isMastered && <Check className="h-3 w-3" />}
                      {w.word}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                const firstUnmastered = m.words.findIndex((w) => !w.isMastered);
                setWordIdx(firstUnmastered >= 0 ? firstUnmastered : 0);
                setFlipped(false);
                setWordModalOpen(true);
              }}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all cursor-pointer ${
                activeStep === 1
                  ? "bg-indigo-600 text-white hover:bg-indigo-700 shadow-xs"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              <BookOpen className="h-4 w-4" />
              {step1Done ? "复习今日词卡" : "开始第 1 步：闪卡闯关"}
            </button>
          </div>
        </div>

        {/* Step 2: Today's Python 3 Lifesaver Template */}
        <div
          className={`rounded-2xl border bg-white p-5 transition-all ${
            activeStep === 2
              ? "border-indigo-500 ring-4 ring-indigo-500/10 shadow-sm"
              : "border-slate-200/90 shadow-xs"
          }`}
        >
          <div className="flex items-center justify-between gap-4">
            <div className="flex min-w-0 flex-1 items-start gap-4">
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold ${
                  step2Done
                    ? "bg-emerald-500 text-white"
                    : activeStep === 2
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100 text-slate-600"
                }`}
              >
                {step2Done ? <Check className="h-5 w-5" /> : "02"}
              </div>
              <div className="min-w-0 space-y-1">
                <h2 className="text-base font-semibold text-slate-900">
                  过一遍今日 Python 3 保命模板：{m.template.title}
                </h2>
                <p className="text-xs text-slate-500">
                  适用场景：{m.template.whenToUse}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setTplModalOpen(true)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all cursor-pointer ${
                activeStep === 2
                  ? "bg-indigo-600 text-white hover:bg-indigo-700 shadow-xs"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              <Code2 className="h-4 w-4" />
              {step2Done ? "再次查看模板" : "开始第 2 步：查看模板"}
            </button>
          </div>
        </div>

        {/* Step 3: Ordered 4-Problem Challenge Queue */}
        <div
          className={`rounded-2xl border bg-white p-5 transition-all ${
            activeStep === 3 && !step3Done
              ? "border-indigo-500 ring-4 ring-indigo-500/10 shadow-sm"
              : "border-slate-200/90 shadow-xs"
          }`}
        >
          <div className="flex items-start gap-4 mb-4">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold ${
                step3Done
                  ? "bg-emerald-500 text-white"
                  : activeStep === 3
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-100 text-slate-600"
              }`}
            >
              {step3Done ? <Check className="h-5 w-5" /> : "03"}
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-base font-semibold text-slate-900">
                  动手攻克今日 {m.problemsTotalCount} 道真题
                </h2>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium tabular-nums text-slate-600">
                  已通过 {m.problemsDoneCount} / {m.problemsTotalCount} 题
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                已按从易到难排好顺序。单题思考满 35 分钟若仍无头绪，直接在沙箱切到「模板与题解」理解后重写，切忌死磕。
              </p>
            </div>
          </div>

          <div className="space-y-2.5 pl-13">
            {m.problems.map((prob, idx) => {
              const isNextTarget =
                !prob.isSolved &&
                m.problems.findIndex((x) => !x.isSolved) === idx;
              const estMin = prob.score === 20 ? 18 : prob.score === 25 ? 35 : 48;
              return (
                <div
                  key={prob.id}
                  className={`group flex items-center justify-between gap-4 rounded-xl border p-4 transition-all ${
                    prob.isSolved
                      ? "border-emerald-200 bg-emerald-50/40"
                      : isNextTarget && activeStep === 3
                        ? "border-indigo-300 bg-indigo-50/30"
                        : "border-slate-200/80 bg-slate-50/40 hover:border-slate-300 hover:bg-white"
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-slate-200/70 px-2 py-0.5 text-xs font-semibold text-slate-700">
                        第 {idx + 1} 题
                      </span>
                      <span className="font-mono text-sm font-bold text-slate-900">
                        {prob.id}
                      </span>
                      <span className="text-sm font-semibold text-slate-900">
                        {prob.title}
                      </span>
                      <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-semibold tabular-nums text-indigo-700">
                        {prob.score} 分
                      </span>
                      {pyStrategyBadge(prob)}
                      <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                        <Timer className="h-3.5 w-3.5" /> 建议 {estMin} 分钟
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-600 line-clamp-2">
                      {prob.summaryZh}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenProblem(prob.id)}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
                      prob.isSolved
                        ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                        : isNextTarget && activeStep === 3
                          ? "bg-indigo-600 text-white hover:bg-indigo-700 shadow-xs"
                          : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    {prob.isSolved ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" /> 已通过 · 回看
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5 fill-current" /> 去做这题
                        <ArrowRight className="h-3.5 w-3.5" />
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer Archive / Advance Mission Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/90 bg-white px-5 py-4 shadow-xs">
          <div className="flex items-center gap-2.5 text-xs text-slate-600">
            <Sparkles className="h-4 w-4 text-indigo-600" />
            <span>
              {doneSteps === 3
                ? "太棒了！今日 3 步已全部打勾，点击右侧打卡即可立即开启下一关！"
                : "当天学完准备休息时，随时点击右侧打卡即可归档今日进度并自动重排后续任务。"}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setCheckinOpen(true)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-all cursor-pointer ${
              doneSteps === 3
                ? "bg-emerald-600 text-white hover:bg-emerald-700 shadow-xs"
                : "bg-slate-900 text-white hover:bg-slate-800"
            }`}
          >
            <CheckCircle2 className="h-4 w-4" />
            {doneSteps === 3 ? "今日圆满通关 · 开启下一关" : "结束今日学习并打卡"}
          </button>
        </div>
      </div>

      {/* Modal 1: Interactive 6-Word + 1-Sentence Flashcard Sprint */}
      {wordModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-indigo-600" />
                <span className="text-sm font-semibold text-slate-900">
                  第 1 步 · 今日 PAT 核心词与生死句式闪卡
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono text-xs text-slate-500">
                  {wordIdx + 1} / {m.words.length + 1}
                </span>
                <button
                  type="button"
                  onClick={() => setWordModalOpen(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {wordIdx < m.words.length ? (
              (() => {
                const w = m.words[wordIdx];
                return (
                  <div className="mt-5 space-y-4">
                    <div
                      onClick={() => setFlipped((f) => !f)}
                      className="cursor-pointer rounded-2xl border border-slate-200 bg-slate-50/80 p-6 transition-all hover:border-indigo-300"
                    >
                      <div className="flex items-center justify-between text-xs text-slate-400">
                        <span>{w.moduleName}</span>
                        <span>真题出现 {w.corpusCount} 次 · 点击卡片或按空格查看解析</span>
                      </div>
                      <div className="mt-4 text-center">
                        <div className="flex items-center justify-center gap-3">
                          <div className="font-mono text-3xl font-bold tracking-tight text-indigo-600">
                            {w.word}
                          </div>
                          <SpeakButton
                            text={w.word}
                            idKey={`fc_btn_${w.word}`}
                            voice={ttsSettings?.voice}
                            rate={ttsSettings?.rate}
                            label="发音"
                          />
                        </div>
                        <div className="mt-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenDictionary(w.word);
                            }}
                            className="text-[11.5px] font-semibold text-indigo-600 hover:underline cursor-pointer"
                          >
                            在词典中查看音标与真题原句 &rarr;
                          </button>
                        </div>
                        {flipped ? (
                          <div className="mt-4 space-y-2.5 text-left border-t border-slate-200/80 pt-4">
                            <div className="text-base font-bold text-slate-900">
                              {w.meaningZh}
                            </div>
                            <div className="rounded-xl bg-amber-50/90 p-3 text-xs leading-relaxed text-amber-900 ring-1 ring-amber-500/20">
                              <strong>考场防坑映射：</strong>
                              {w.examTip}
                            </div>
                          </div>
                        ) : (
                          <div className="mt-6 text-xs font-medium text-slate-400">
                            先在脑中回想它在 PAT 题面里的含义，再点击翻面核对 &rarr;
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2">
                      <button
                        type="button"
                        disabled={wordIdx === 0}
                        onClick={() => {
                          setWordIdx((i) => Math.max(0, i - 1));
                          setFlipped(false);
                        }}
                        className="rounded-xl px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                      >
                        &larr; 上一个
                      </button>

                      <div className="flex items-center gap-2">
                        {!flipped && (
                          <button
                            type="button"
                            onClick={() => setFlipped(true)}
                            className="rounded-xl bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer"
                          >
                            翻看释义 (Space)
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleMarkWordAndNext(w.word, w.isMastered)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" />
                          {w.isMastered ? "已记熟 · 下一个" : "记熟了 · 下一个"}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()
            ) : (
              <div className="mt-5 space-y-4">
                <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-block rounded-md bg-indigo-600 px-2.5 py-0.5 text-xs font-semibold text-white">
                      今日必背考场生死句式（{m.sentence.trapLevel}）
                    </span>
                    <SpeakButton
                      text={m.sentence.pattern.split("/")[0].replace(/\.\.\./g, " ")}
                      idKey="fc_sent_btn"
                      voice={ttsSettings?.voice}
                      rate={ttsSettings?.rate}
                      label="朗读句式"
                    />
                  </div>
                  <div className="font-mono text-sm font-bold text-slate-900">
                    {m.sentence.pattern}
                  </div>
                  <div className="text-xs text-slate-600">
                    <strong>精准译文：</strong>
                    {m.sentence.translation}
                  </div>
                  <div className="rounded-xl bg-white p-3 text-xs leading-relaxed text-emerald-800 ring-1 ring-indigo-200">
                    <strong>Python 3 代码直译：</strong>
                    {m.sentence.codingMapping}
                  </div>
                </div>
                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => setWordIdx(m.words.length - 1)}
                    className="rounded-xl px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                  >
                    &larr; 返回单词卡
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWordModalOpen(false);
                      onNotify("第 1 步单词与句式已完成！接着点开第 2 步看一眼今日模板吧。");
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                  >
                    <CheckCircle2 className="h-4 w-4" /> 完成第 1 步
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal 2: Syntax-Highlighted Python 3 Template Walkthrough */}
      {tplModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-3xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {m.template.title}
                </h3>
                <p className="text-xs text-slate-500">
                  适用场景：{m.template.whenToUse}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTplModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div className="rounded-xl bg-amber-50 p-3.5 text-xs text-amber-900 ring-1 ring-amber-500/20">
                <div className="font-semibold mb-1">考场防坑要点：</div>
                <ul className="list-disc pl-4 space-y-0.5">
                  {m.template.pitfalls.map((pit, i) => (
                    <li key={i}>{pit}</li>
                  ))}
                </ul>
              </div>

              <div className="overflow-hidden rounded-xl border border-slate-800">
                <CodeMirror
                  value={m.template.code}
                  height="290px"
                  theme={oneDark}
                  extensions={[python()]}
                  editable={false}
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(m.template.code);
                    onNotify("已复制 Python 3 模板到系统剪贴板！");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" /> 复制代码
                </button>
                <button
                  type="button"
                  onClick={handleConfirmTemplate}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                >
                  <CheckCircle2 className="h-4 w-4" /> 我已看懂今日模板（完成第 2 步）
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal 3: End-of-Day Checkin & Advance */}
      {checkinOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4">
          <form
            onSubmit={handleFinishDay}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                归档第 {m.batchIndex} 关进度并生成下一关
              </h3>
              <button
                type="button"
                onClick={() => setCheckinOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-semibold text-slate-700">今日实际投入时长（小时）</span>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  max="16"
                  value={ciHours}
                  onChange={(e) => setCiHours(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold text-slate-700">
                  套卷模考得分（选填，平时练习留空即可）
                </span>
                <input
                  type="number"
                  min="0"
                  max="100"
                  placeholder="0 ~ 100"
                  value={ciMock}
                  onChange={(e) => setCiMock(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold text-slate-700">今日错因与复盘备忘（选填）</span>
                <input
                  type="text"
                  placeholder="例如：1002 多项式全抵消为0时末尾不能带空格"
                  value={ciNote}
                  onChange={(e) => setCiNote(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCheckinOpen(false)}
                className="rounded-xl px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                取消
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" /> 确认归档并开启下一关
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
