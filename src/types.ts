export interface ProblemSummary {
  id: string;
  title: string;
  score: number;
  timeLimitMs: number;
  memoryLimitKb: number;
  passRate: number;
  acceptCount: number;
  submitCount: number;
  primaryCategory: string;
  algoTags: string[];
  pythonStrategy: "advantage" | "fast_io" | "tight_limit";
  pythonTip: string;
  pythonTemplateId: string;
  summaryZh: string;
  hasPythonSolution: boolean;
  sampleCount: number;
  wordCount: number;
  isRecentExam: boolean;
  isSolved?: boolean;
}

export interface SampleCase {
  label: string;
  input: string;
  output: string;
}

export interface ProblemFull extends ProblemSummary {
  contentEn: string;
  analysisZh: string;
  zhSource: string;
  pintiaUrl: string;
  sampleCases: SampleCase[];
  solutions: {
    python3: string | null;
    python3Source: string | null;
    cppPrimary: string;
    cppPrimarySource: string;
    cppAlt?: string | null;
    cppAltSource?: string | null;
  };
}

export interface PythonTemplate {
  id: string;
  title: string;
  whenToUse: string;
  pitfalls: string[];
  code: string;
}

export interface ProblemDetailPayload {
  problem: ProblemFull;
  template: PythonTemplate | null;
  userRecord: {
    status: string;
    draftCode: string;
    note: string;
    updatedAt?: string;
  };
}

export interface LexiconWord {
  word: string;
  meaningZh: string;
  examTip: string;
  corpusCount: number;
  exampleProblems: string[];
  moduleName?: string;
  isMastered?: boolean;
}

export interface SentencePattern {
  pattern: string;
  translation: string;
  codingMapping: string;
  trapLevel: string;
  exampleId: string;
}

export interface TodayMission {
  batchIndex: number;
  stageGoal: string;
  words: (LexiconWord & { moduleName: string; isMastered: boolean })[];
  wordsDoneCount: number;
  wordsTotalCount: number;
  sentence: SentencePattern;
  template: PythonTemplate;
  templateConfirmed: boolean;
  problems: (ProblemSummary & { isSolved: boolean })[];
  problemsDoneCount: number;
  problemsTotalCount: number;
}

export interface ScheduleDay {
  dayIndex: number;
  date: string;
  phase: string;
  englishTask: string;
  algoFocus: string;
  problemIds: string[];
  milestone?: string;
  blocks: {
    slot: string;
    title: string;
    task: string;
  }[];
}

export interface AdaptivePlan {
  today: string;
  examDate: string;
  daysLeft: number;
  dailyHours: number;
  remainingHours: number;
  currentPredictedScore: number;
  examDayPredictedScore: number;
  hoursNeededFor85: number;
  hoursNeededFor90: number;
  hoursNeededFor95: number;
  acCount: number;
  learningCount: number;
  masteredWordsCount: number;
  totalCoreWords: number;
  englishEffectiveScore: number;
  diagnosticSummary: {
    strengths: string[];
    algoGaps: string[];
    englishGaps: string[];
  };
  schedule: ScheduleDay[];
}

export interface DiagnosticQuestion {
  id: string;
  dimension: "english" | "algo_python";
  subSkill: string;
  prompt: string;
  options: string[];
  answerIndex: number;
  explanation: string;
}

export interface TtsSettings {
  voice: string;
  rate: string;
  autoSpeakFlashcard: boolean;
  selectionLookup: boolean;
  autoCleanCacheOnExit?: boolean;
}

export interface CacheStats {
  fileCount: number;
  totalBytes: number;
  totalKb: number;
  autoCleanCacheOnExit: boolean;
}

export interface ProblemTiming {
  readingSec: number;
  analysisSec: number;
  codingSec: number;
  updatedAt?: string;
}

export type TimerPhase = "idle" | "reading" | "analysis" | "coding";

export interface PetProblemContext {
  id: string;
  title: string;
  score: number;
  primaryCategory: string;
  wordCount: number;
  isSolved: boolean;
}

export interface PetStateSnapshot {
  problem: PetProblemContext | null;
  inProblemPage: boolean;
  phase: TimerPhase;
  running: boolean;
  readingSec: number;
  analysisSec: number;
  codingSec: number;
  readingBudgetSec: number;
  analysisBudgetSec: number;
  codingBudgetSec: number;
  promptOpen: boolean;
  celebrationMsg: string | null;
  hudPoppedOut: boolean;
}

export type PetCommand =
  | { type: "start_phase"; phase: Exclude<TimerPhase, "idle"> }
  | { type: "toggle_pause" }
  | { type: "reset_phase"; phase?: Exclude<TimerPhase, "idle"> | "all" }
  | { type: "dismiss_prompt" }
  | { type: "clear_celebration" }
  | { type: "dock_back" }
  | { type: "focus_main" };

export interface UserState {
  examDate: string;
  dailyHours: number;
  targetScore: number;
  activeBlocker: string;
  masteredWords: string[];
  bookmarkedWords: string[];
  ttsSettings: TtsSettings;
  problemRecords: Record<
    string,
    {
      status: string;
      draftCode: string;
      note: string;
      timing?: ProblemTiming;
      updatedAt?: string;
    }
  >;
  diagnosticResult?: {
    totalScore: number;
    englishScore: number;
    algoScore: number;
    tierLabel: string;
    answers: Record<string, number>;
    details: { id: string; picked: number; correct: boolean }[];
  };
  checkins: {
    date: string;
    hours: number;
    solvedIds: string[];
    mockScore: number | null;
    note: string;
  }[];
}

export interface DictExample {
  pid: string;
  title: string;
  sentence: string;
}

export interface DictEntrySummary {
  word: string;
  phonetic: string;
  zhShort: string;
  tags: string[];
  patCount: number;
  patTip?: string;
  isBookmarked: boolean;
  isMastered: boolean;
}

export interface DictLookupResult {
  found: boolean;
  query: string;
  word: string;
  phonetic: string;
  zh: string;
  en: string;
  lemma: string;
  tags: string[];
  patCount: number;
  patTip: string;
  examples: DictExample[];
  isPatCoreTerm?: boolean;
  isBookmarked: boolean;
  isMastered: boolean;
  source: "offline+pat" | "youdao" | "not_found";
  suggestions: DictEntrySummary[];
}

export interface TtsSynthesizeResponse {
  ok: boolean;
  audioDataUrl?: string;
  cached?: boolean;
  voice?: string;
  error?: string;
}

export interface BootstrapPayload {
  problems: ProblemSummary[];
  algoAnalysis: {
    overview: {
      examStructureLaw: string;
      pythonSurvivability: {
        advantage: number;
        fast_io: number;
        tight_limit: number;
      };
    };
    categories: {
      category: string;
      description: string;
      primaryCount: number;
      totalInvolvedCount: number;
      sharePercent: number;
      avgPassRate: number;
      scoreBreakdown: Record<string, number>;
      pythonBreakdown: {
        advantage: number;
        fast_io: number;
        tight_limit: number;
      };
      mustPracticeIds: string[];
      allProblemIds: string[];
    }[];
    pythonTemplates: PythonTemplate[];
  };
  englishAnalysis: {
    corpusStats: {
      totalWords: number;
      avgWordsPerProblem: number;
      insight: string;
    };
    lexiconModules: {
      module: string;
      count: number;
      words: LexiconWord[];
    }[];
    sentencePatterns: SentencePattern[];
  };
  diagnostic: {
    questions: DiagnosticQuestion[];
  };
  userState: UserState;
  adaptivePlan: AdaptivePlan;
  todayMission: TodayMission;
}

export interface RunPythonResultItem {
  label: string;
  verdict: "AC" | "PE" | "WA" | "TLE" | "NZEC" | "DONE";
  elapsedMs: number;
  actual: string;
  expected?: string;
  stderr: string;
}

export interface RunPythonResponse {
  mode: "samples" | "custom";
  warnings: string[];
  results: RunPythonResultItem[];
}

export interface PatCoachAPI {
  bootstrap: () => Promise<BootstrapPayload>;
  getProblem: (pid: string) => Promise<ProblemDetailPayload>;
  updateProgress: (payload: Record<string, unknown>) => Promise<Partial<BootstrapPayload>>;
  confirmTemplate: () => Promise<Partial<BootstrapPayload>>;
  completeMission: (payload: {
    hours: number;
    mockScore: string;
    note: string;
  }) => Promise<Partial<BootstrapPayload>>;
  submitDiagnostic: (
    answers: Record<string, number>
  ) => Promise<Partial<BootstrapPayload> & { userState: UserState }>;
  runPython: (payload: {
    problemId: string;
    code: string;
    customInput?: string;
  }) => Promise<RunPythonResponse>;
  lookupWord: (query: string) => Promise<DictLookupResult>;
  searchDictionary: (
    query: string,
    mode?: "search" | "bookmarks" | "pat_top"
  ) => Promise<DictEntrySummary[]>;
  synthesizeSpeech: (payload: {
    text: string;
    voice?: string;
    rate?: string;
  }) => Promise<TtsSynthesizeResponse>;
  getCacheStats: () => Promise<CacheStats>;
  clearCacheNow: () => Promise<{
    ok: boolean;
    removedFiles: number;
    freedKb: number;
  }>;
  toggleHud: () => Promise<{ open: boolean }>;
  getHudStatus: () => Promise<{ open: boolean }>;
  pushPetState: (state: PetStateSnapshot) => Promise<{ ok: boolean }>;
  getPetState: () => Promise<PetStateSnapshot | null>;
  sendPetCommand: (cmd: PetCommand) => Promise<{ ok: boolean }>;
  setHudIgnoreMouse: (ignore: boolean) => void;
  moveHudBy: (dx: number, dy: number) => void;
  onPetStateChanged: (cb: (state: PetStateSnapshot) => void) => () => void;
  onPetCommand: (cb: (cmd: PetCommand) => void) => () => void;
  onHudStatusChanged: (cb: (payload: { open: boolean }) => void) => () => void;
  openExternal: (url: string) => Promise<{ ok: boolean }>;
}

declare global {
  interface Window {
    patCoach: PatCoachAPI;
  }
}
