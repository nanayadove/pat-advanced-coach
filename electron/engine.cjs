const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const crypto = require("node:crypto");
const https = require("node:https");
const readline = require("node:readline");
const { spawn } = require("node:child_process");

function resolvePythonCommand() {
  const candidates = [
    "C:\\Python313\\python.exe",
    "C:\\Users\\26574\\.dsh\\dsh-runtimes\\dsh-primary-runtime\\dependencies\\python\\python.exe",
    "python",
  ];
  for (const c of candidates) {
    if (c === "python" || fs.existsSync(c)) return c;
  }
  return "python";
}

function fetchJsonHttps(urlStr, timeoutMs = 6000) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      urlStr,
      {
        headers: {
          "User-Agent": "Mozilla/5.0",
          Accept: "application/json",
        },
        timeout: timeoutMs,
      },
      (res) => {
        let raw = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => {
          if (raw.length < 500000) raw += chunk;
        });
        res.on("end", () => {
          try {
            resolve(JSON.parse(raw));
          } catch (err) {
            reject(err);
          }
        });
      }
    );
    req.on("timeout", () => {
      req.destroy(new Error("Dictionary API timeout"));
    });
    req.on("error", reject);
  });
}

const IRREGULAR_STEMS = {
  vertices: "vertex",
  indices: "index",
  matrices: "matrix",
  leaves: "leaf",
  halves: "half",
  children: "child",
  men: "man",
  women: "woman",
  mice: "mouse",
  teeth: "tooth",
  feet: "foot",
  geese: "goose",
  criteria: "criterion",
  phenomena: "phenomenon",
  parentheses: "parenthesis",
  analyses: "analysis",
};

const DEFAULT_TTS_SETTINGS = {
  voice: "en-US-JennyNeural",
  rate: "+0%",
  autoSpeakFlashcard: true,
  selectionLookup: true,
  autoCleanCacheOnExit: true,
};

class PatCoachEngine {
  constructor(repoRoot) {
    this.repoRoot = repoRoot;
    this.dataDir = path.join(repoRoot, "data", "processed");
    this.userProgressPath = path.join(repoRoot, "data", "user_progress.json");
    this.ttsCacheDir = path.join(repoRoot, "data", "tts_cache");
    this.pythonExe = resolvePythonCommand();

    this.problems = JSON.parse(
      fs.readFileSync(path.join(this.dataDir, "pat_problems_179.json"), "utf8")
    );
    this.problemMap = new Map(this.problems.map((p) => [p.id, p]));
    this.algoAnalysis = JSON.parse(
      fs.readFileSync(path.join(this.dataDir, "pat_algo_analysis.json"), "utf8")
    );
    this.englishAnalysis = JSON.parse(
      fs.readFileSync(path.join(this.dataDir, "pat_english_analysis.json"), "utf8")
    );
    this.diagnostic = JSON.parse(
      fs.readFileSync(path.join(this.dataDir, "pat_diagnostic.json"), "utf8")
    );
    this.templateMap = new Map(
      this.algoAnalysis.pythonTemplates.map((t) => [t.id, t])
    );

    const dictPath = path.join(this.dataDir, "pat_offline_dict.json");
    this.offlineDict = fs.existsSync(dictPath)
      ? JSON.parse(fs.readFileSync(dictPath, "utf8"))
      : {};
    this.offlineDictValues = Object.values(this.offlineDict);

    this.allLexiconWords = [];
    for (const mod of this.englishAnalysis.lexiconModules) {
      for (const w of mod.words) {
        this.allLexiconWords.push({ ...w, moduleName: mod.module });
      }
    }
    this.coreWordMap = new Map(
      this.allLexiconWords.map((w) => [w.word.toLowerCase(), w])
    );

    this.userState = this._loadOrInitState();

    // Persistent Neural TTS Worker state
    this.ttsProcess = null;
    this.ttsPending = new Map();
    this.ttsSeq = 1;
  }

  getCacheStats() {
    let fileCount = 0;
    let totalBytes = 0;
    if (fs.existsSync(this.ttsCacheDir)) {
      for (const name of fs.readdirSync(this.ttsCacheDir)) {
        const fp = path.join(this.ttsCacheDir, name);
        try {
          const st = fs.statSync(fp);
          if (st.isFile()) {
            fileCount += 1;
            totalBytes += st.size;
          }
        } catch {
          // ignore
        }
      }
    }
    return {
      fileCount,
      totalBytes,
      totalKb: Number((totalBytes / 1024).toFixed(1)),
      autoCleanCacheOnExit:
        this.userState?.ttsSettings?.autoCleanCacheOnExit !== false,
    };
  }

  cleanTempCaches() {
    let removedFiles = 0;
    let freedBytes = 0;

    // 1. Clean Neural TTS audio cache directory (data/tts_cache)
    if (fs.existsSync(this.ttsCacheDir)) {
      for (const name of fs.readdirSync(this.ttsCacheDir)) {
        const fp = path.join(this.ttsCacheDir, name);
        try {
          const st = fs.statSync(fp);
          if (st.isFile()) {
            freedBytes += st.size;
            fs.unlinkSync(fp);
            removedFiles += 1;
          }
        } catch {
          // ignore locked file
        }
      }
      try {
        fs.rmdirSync(this.ttsCacheDir);
      } catch {
        // ignore if non-empty
      }
    }

    // 2. Clean any leftover temporary Python sandbox scripts in OS temp dir
    try {
      const tmpDir = os.tmpdir();
      for (const name of fs.readdirSync(tmpDir)) {
        if (/^pat_solution_\d+_\d+\.py$/.test(name)) {
          const fp = path.join(tmpDir, name);
          try {
            const st = fs.statSync(fp);
            freedBytes += st.size;
            fs.unlinkSync(fp);
            removedFiles += 1;
          } catch {
            // ignore
          }
        }
      }
    } catch {
      // ignore
    }

    return {
      ok: true,
      removedFiles,
      freedKb: Number((freedBytes / 1024).toFixed(1)),
    };
  }

  dispose() {
    if (this.ttsProcess && !this.ttsProcess.killed) {
      try {
        this.ttsProcess.kill();
      } catch {
        // ignore
      }
      this.ttsProcess = null;
    }
    if (this.userState?.ttsSettings?.autoCleanCacheOnExit !== false) {
      this.cleanTempCaches();
    }
  }

  _loadOrInitState() {
    if (fs.existsSync(this.userProgressPath)) {
      try {
        const raw = JSON.parse(fs.readFileSync(this.userProgressPath, "utf8"));
        const rawMastered = Array.isArray(raw.masteredWords)
          ? raw.masteredWords
          : [];
        const cleanMastered = Array.from(
          new Set(
            rawMastered
              .map((w) => this.coreWordMap.get(String(w).toLowerCase())?.word)
              .filter(Boolean)
          )
        );
        const state = {
          examDate: raw.examDate || "2026-12-26",
          dailyHours: Number(raw.dailyHours) || 8,
          targetScore: Number(raw.targetScore) || 92,
          activeBlocker: raw.activeBlocker || "english_slow",
          masteredWords: cleanMastered,
          bookmarkedWords: Array.isArray(raw.bookmarkedWords)
            ? raw.bookmarkedWords
            : [],
          ttsSettings: {
            ...DEFAULT_TTS_SETTINGS,
            ...(raw.ttsSettings || {}),
          },
          problemRecords: raw.problemRecords || {},
          diagnosticResult: raw.diagnosticResult || null,
          checkins: Array.isArray(raw.checkins) ? raw.checkins : [],
          currentMission: raw.currentMission || null,
        };
        if (cleanMastered.length !== rawMastered.length) {
          fs.writeFileSync(
            this.userProgressPath,
            JSON.stringify(state, null, 2),
            "utf8"
          );
        }
        return state;
      } catch {
        // fallback below
      }
    }
    const seeded = {
      examDate: "2026-12-26",
      dailyHours: 8,
      targetScore: 92,
      activeBlocker: "english_slow",
      masteredWords: [],
      bookmarkedWords: [],
      ttsSettings: { ...DEFAULT_TTS_SETTINGS },
      problemRecords: {},
      diagnosticResult: {
        totalScore: 40,
        englishScore: 20,
        algoScore: 60,
        tierLabel: "英语急需破冰 · 算法底座良好",
        answers: {
          en_q1: 3,
          en_q2: 0,
          en_q3: 2,
          en_q4: 1,
          en_q5: 2,
          py_q6: 0,
          py_q7: 1,
          py_q8: 2,
          py_q9: 1,
          py_q10: 0,
        },
        details: [
          { id: "en_q1", picked: 3, correct: false },
          { id: "en_q2", picked: 0, correct: false },
          { id: "en_q3", picked: 2, correct: false },
          { id: "en_q4", picked: 1, correct: false },
          { id: "en_q5", picked: 2, correct: true },
          { id: "py_q6", picked: 0, correct: true },
          { id: "py_q7", picked: 1, correct: false },
          { id: "py_q8", picked: 2, correct: false },
          { id: "py_q9", picked: 1, correct: true },
          { id: "py_q10", picked: 0, correct: true },
        ],
      },
      checkins: [],
      currentMission: null,
    };
    fs.writeFileSync(this.userProgressPath, JSON.stringify(seeded, null, 2), "utf8");
    return seeded;
  }

  _saveState() {
    fs.mkdirSync(path.dirname(this.userProgressPath), { recursive: true });
    fs.writeFileSync(
      this.userProgressPath,
      JSON.stringify(this.userState, null, 2),
      "utf8"
    );
  }

  /* ================= Neural TTS Daemon ================= */
  _ensureTtsWorker() {
    if (this.ttsProcess && !this.ttsProcess.killed) {
      return this.ttsProcess;
    }
    const workerScript = path.join(__dirname, "tts_worker.py");
    const proc = spawn(this.pythonExe, ["-u", workerScript], {
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"],
      env: { ...process.env, PYTHONUTF8: "1" },
    });

    const rl = readline.createInterface({ input: proc.stdout });
    rl.on("line", (line) => {
      try {
        const msg = JSON.parse(line);
        if (msg.id && this.ttsPending.has(msg.id)) {
          const { resolve, timer } = this.ttsPending.get(msg.id);
          clearTimeout(timer);
          this.ttsPending.delete(msg.id);
          resolve(msg);
        }
      } catch {
        // ignore non-json stdout
      }
    });

    proc.on("close", () => {
      for (const [, pending] of this.ttsPending.entries()) {
        clearTimeout(pending.timer);
        pending.resolve({ ok: false, error: "TTS worker closed" });
      }
      this.ttsPending.clear();
      if (this.ttsProcess === proc) this.ttsProcess = null;
    });

    this.ttsProcess = proc;
    return proc;
  }

  async synthesizeSpeech({ text, voice, rate }) {
    const cleanText = String(text || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 1800);
    if (!cleanText) return { ok: false, error: "朗读文本为空" };

    const selectedVoice =
      voice || this.userState.ttsSettings?.voice || "en-US-JennyNeural";
    const selectedRate =
      rate || this.userState.ttsSettings?.rate || "+0%";

    fs.mkdirSync(this.ttsCacheDir, { recursive: true });
    const hash = crypto
      .createHash("sha1")
      .update(`${selectedVoice}|${selectedRate}|${cleanText}`)
      .digest("hex");
    const outPath = path.join(this.ttsCacheDir, `${hash}.mp3`);

    if (fs.existsSync(outPath) && fs.statSync(outPath).size > 128) {
      const b64 = fs.readFileSync(outPath).toString("base64");
      return {
        ok: true,
        cached: true,
        voice: selectedVoice,
        audioDataUrl: `data:audio/mpeg;base64,${b64}`,
      };
    }

    const proc = this._ensureTtsWorker();
    const reqId = `tts_${this.ttsSeq++}`;

    const workerRes = await new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.ttsPending.delete(reqId);
        resolve({ ok: false, error: "Neural TTS 请求超时，已自动回退本地语音" });
      }, 15000);
      this.ttsPending.set(reqId, { resolve, timer });
      try {
        proc.stdin.write(
          JSON.stringify({
            id: reqId,
            text: cleanText,
            voice: selectedVoice,
            rate: selectedRate,
            outPath,
          }) + "\n"
        );
      } catch (err) {
        clearTimeout(timer);
        this.ttsPending.delete(reqId);
        resolve({ ok: false, error: String(err) });
      }
    });

    const actualOutPath = workerRes.outPath || outPath;
    if (workerRes.ok && fs.existsSync(actualOutPath)) {
      const b64 = fs.readFileSync(actualOutPath).toString("base64");
      const mime = actualOutPath.endsWith(".wav") ? "audio/wav" : "audio/mpeg";
      return {
        ok: true,
        cached: false,
        voice: selectedVoice,
        audioDataUrl: `data:${mime};base64,${b64}`,
      };
    }
    return {
      ok: false,
      error: workerRes.error || "语音模型合成失败",
    };
  }

  /* ================= Smart Dictionary & Wordbook Plugin ================= */
  _toSummaryItem(entry) {
    const masteredSet = new Set(this.userState.masteredWords || []);
    const bookmarkSet = new Set(this.userState.bookmarkedWords || []);
    return {
      word: entry.w,
      phonetic: entry.p || "",
      zhShort: (entry.zh || "").split("\n")[0].slice(0, 68),
      tags: entry.t || [],
      patCount: entry.c || 0,
      patTip: entry.patTip || "",
      isBookmarked: bookmarkSet.has(entry.w),
      isMastered: masteredSet.has(entry.w),
    };
  }

  _findOfflineEntry(rawWord) {
    const lw = rawWord.toLowerCase();
    if (this.offlineDict[lw]) return this.offlineDict[lw];
    if (IRREGULAR_STEMS[lw] && this.offlineDict[IRREGULAR_STEMS[lw]]) {
      return this.offlineDict[IRREGULAR_STEMS[lw]];
    }

    // Standard English morphological stemming candidates
    const candidates = [];
    if (lw.endsWith("ies") && lw.length > 4) candidates.push(lw.slice(0, -3) + "y");
    if (lw.endsWith("ves") && lw.length > 4) {
      candidates.push(lw.slice(0, -3) + "f", lw.slice(0, -3) + "fe");
    }
    if (lw.endsWith("es") && lw.length > 3) {
      candidates.push(lw.slice(0, -2), lw.slice(0, -1));
    }
    if (lw.endsWith("s") && lw.length > 2) candidates.push(lw.slice(0, -1));
    if (lw.endsWith("ied") && lw.length > 4) candidates.push(lw.slice(0, -3) + "y");
    if (lw.endsWith("ed") && lw.length > 3) {
      candidates.push(lw.slice(0, -2), lw.slice(0, -1));
      if (lw.length > 4 && lw[lw.length - 3] === lw[lw.length - 4]) {
        candidates.push(lw.slice(0, -3));
      }
    }
    if (lw.endsWith("ing") && lw.length > 4) {
      candidates.push(lw.slice(0, -3), lw.slice(0, -3) + "e");
      if (lw.length > 5 && lw[lw.length - 4] === lw[lw.length - 5]) {
        candidates.push(lw.slice(0, -4));
      }
    }
    if (lw.endsWith("ly") && lw.length > 4) {
      candidates.push(lw.slice(0, -2));
      if (lw.endsWith("ily")) candidates.push(lw.slice(0, -3) + "y");
    }
    if (lw.endsWith("er") && lw.length > 4) {
      candidates.push(lw.slice(0, -2), lw.slice(0, -1));
    }
    if (lw.endsWith("est") && lw.length > 5) {
      candidates.push(lw.slice(0, -3), lw.slice(0, -2));
    }

    for (const c of candidates) {
      if (this.offlineDict[c]) return this.offlineDict[c];
    }
    return null;
  }

  searchDictionary(query = "", mode = "search") {
    const bookmarkSet = new Set(this.userState.bookmarkedWords || []);
    if (mode === "bookmarks") {
      const list = Array.from(bookmarkSet).map((w) => {
        const entry = this.offlineDict[w] || {
          w,
          p: "",
          zh: "生词本收藏词汇（点击查看完整在线释义）",
          t: ["生词本"],
          c: 0,
        };
        return this._toSummaryItem(entry);
      });
      return list;
    }

    if (mode === "pat_top") {
      return this.offlineDictValues
        .filter((e) => (e.c || 0) > 0 || e.patTip)
        .sort((a, b) => {
          const aCore = a.patTip ? 1 : 0;
          const bCore = b.patTip ? 1 : 0;
          if (aCore !== bCore) return bCore - aCore;
          return (b.c || 0) - (a.c || 0);
        })
        .slice(0, 100)
        .map((e) => this._toSummaryItem(e));
    }

    const q = String(query || "").trim().toLowerCase();
    if (!q) {
      return this.searchDictionary("", "pat_top").slice(0, 30);
    }

    const isChinese = /[\u4e00-\u9fff]/.test(q);
    const matches = [];
    for (const e of this.offlineDictValues) {
      if (isChinese) {
        if ((e.zh && e.zh.includes(q)) || (e.patTip && e.patTip.includes(q))) {
          matches.push({ entry: e, rank: e.patTip ? 0 : e.c > 0 ? 1 : 2 });
        }
      } else {
        if (e.w === q) matches.push({ entry: e, rank: 0 });
        else if (e.w.startsWith(q)) {
          matches.push({ entry: e, rank: e.patTip ? 1 : e.c > 0 ? 2 : 3 });
        }
      }
    }

    matches.sort((a, b) => {
      if (a.rank !== b.rank) return a.rank - b.rank;
      if ((b.entry.c || 0) !== (a.entry.c || 0)) {
        return (b.entry.c || 0) - (a.entry.c || 0);
      }
      return a.entry.w.length - b.entry.w.length;
    });

    return matches.slice(0, 35).map((m) => this._toSummaryItem(m.entry));
  }

  async lookupWord(rawQuery) {
    const cleaned = String(rawQuery || "")
      .replace(/^[^a-zA-Z\u4e00-\u9fff]+|[^a-zA-Z\u4e00-\u9fff]+$/g, "")
      .replace(/\s+/g, " ")
      .trim();

    if (!cleaned) {
      return {
        found: false,
        query: "",
        word: "",
        phonetic: "",
        zh: "",
        en: "",
        lemma: "",
        tags: [],
        patCount: 0,
        patTip: "",
        examples: [],
        isPatCoreTerm: false,
        isBookmarked: false,
        isMastered: false,
        source: "not_found",
        suggestions: this.searchDictionary("", "pat_top").slice(0, 12),
      };
    }

    const masteredSet = new Set(this.userState.masteredWords || []);
    const bookmarkSet = new Set(this.userState.bookmarkedWords || []);

    // 1. Check offline PAT + ECDICT dictionary (single word or hyphenated term)
    if (!cleaned.includes(" ") && !/[\u4e00-\u9fff]/.test(cleaned)) {
      const hit = this._findOfflineEntry(cleaned);
      if (hit) {
        // Also merge lemma's patTip or examples if inflected form didn't carry them
        const baseLemma = hit.l && this.offlineDict[hit.l] ? this.offlineDict[hit.l] : null;
        const patTip = hit.patTip || baseLemma?.patTip || "";
        const examples = hit.ex || baseLemma?.ex || [];
        const patCount = Math.max(hit.c || 0, baseLemma?.c || 0);
        const coreMatch =
          this.coreWordMap.get(hit.w.toLowerCase()) ||
          (baseLemma ? this.coreWordMap.get(baseLemma.w.toLowerCase()) : null);
        return {
          found: true,
          query: cleaned,
          word: coreMatch ? coreMatch.word : hit.w,
          phonetic: hit.p || baseLemma?.p || "",
          zh: hit.zh,
          en: hit.en || baseLemma?.en || "",
          lemma: hit.l || (hit.w !== cleaned.toLowerCase() ? hit.w : ""),
          tags: hit.t || [],
          patCount,
          patTip,
          examples,
          isPatCoreTerm: Boolean(coreMatch),
          isBookmarked: bookmarkSet.has(hit.w),
          isMastered: coreMatch ? masteredSet.has(coreMatch.word) : false,
          source: "offline+pat",
          suggestions: this.searchDictionary(hit.w.slice(0, 4), "search")
            .filter((x) => x.word !== hit.w)
            .slice(0, 6),
        };
      }
    }

    // 2. Fallback to Youdao Live Dictionary Suggest/Translate API (handles phrases, proper terms, or Chinese->English)
    try {
      const url = `https://dict.youdao.com/suggest?num=5&doctype=json&q=${encodeURIComponent(
        cleaned
      )}`;
      const yd = await fetchJsonHttps(url, 5000);
      const entries = yd?.data?.entries || [];
      if (entries.length > 0) {
        const top = entries[0];
        const wKey = (top.entry || cleaned).toLowerCase();
        const localMatch = this.offlineDict[wKey];
        const coreMatch = this.coreWordMap.get(wKey);
        return {
          found: true,
          query: cleaned,
          word: coreMatch ? coreMatch.word : top.entry || cleaned,
          phonetic: localMatch?.p || "",
          zh: entries
            .slice(0, 3)
            .map((e, i) => (i === 0 ? e.explain : `• ${e.entry}: ${e.explain}`))
            .join("\n"),
          en: localMatch?.en || "",
          lemma: localMatch?.l || "",
          tags: localMatch?.t || ["在线词典"],
          patCount: localMatch?.c || 0,
          patTip: localMatch?.patTip || "",
          examples: localMatch?.ex || [],
          isPatCoreTerm: Boolean(coreMatch),
          isBookmarked: bookmarkSet.has(wKey),
          isMastered: coreMatch ? masteredSet.has(coreMatch.word) : false,
          source: "youdao",
          suggestions: this.searchDictionary(cleaned.slice(0, 3), "search").slice(
            0,
            6
          ),
        };
      }
    } catch {
      // network offline — continue to graceful suggestions
    }

    const suggestions = this.searchDictionary(cleaned.slice(0, 3), "search").slice(
      0,
      8
    );
    return {
      found: false,
      query: cleaned,
      word: cleaned,
      phonetic: "",
      zh: "未在本地词库中找到精确词条（你仍可点击右上角喇叭用神经网络语音模型朗读该词/句）。",
      en: "",
      lemma: "",
      tags: [],
      patCount: 0,
      patTip: "",
      examples: [],
      isPatCoreTerm: false,
      isBookmarked: bookmarkSet.has(cleaned.toLowerCase()),
      isMastered: false,
      source: "not_found",
      suggestions,
    };
  }

  /* ================= Existing Core Study Methods ================= */
  getSummaryProblems() {
    const recs = this.userState.problemRecords || {};
    return this.problems.map((p) => ({
      id: p.id,
      title: p.title,
      score: p.score,
      timeLimitMs: p.timeLimitMs,
      memoryLimitKb: p.memoryLimitKb,
      passRate: p.passRate,
      acceptCount: p.acceptCount,
      submitCount: p.submitCount,
      primaryCategory: p.primaryCategory,
      algoTags: p.algoTags,
      pythonStrategy: p.pythonStrategy,
      pythonTip: p.pythonTip,
      pythonTemplateId: p.pythonTemplateId,
      summaryZh: p.summaryZh,
      hasPythonSolution: Boolean(p.solutions && p.solutions.python3),
      sampleCount: (p.sampleCases || []).length,
      wordCount: p.wordCount,
      isRecentExam: Number(p.id) >= 1140,
      isSolved: recs[p.id]?.status === "ac_python",
    }));
  }

  computeAdaptivePlan() {
    const todayStr = "2026-12-09";
    const todayDate = new Date(`${todayStr}T00:00:00`);
    const examDateStr = this.userState.examDate || "2026-12-26";
    const examDate = new Date(`${examDateStr}T00:00:00`);
    const daysLeft = Math.max(
      1,
      Math.round((examDate.getTime() - todayDate.getTime()) / 86400000)
    );
    const dailyHours = Number(this.userState.dailyHours) || 8;
    const remainingHours = Math.round(daysLeft * dailyHours * 10) / 10;

    const recs = this.userState.problemRecords || {};
    const acSet = new Set();
    let learningCount = 0;
    for (const [pid, r] of Object.entries(recs)) {
      if (r.status === "ac_python") acSet.add(pid);
      else if (r.status === "learning" || r.status === "review_tle") learningCount++;
    }

    const masteredCoreList = (this.userState.masteredWords || []).filter((w) =>
      this.coreWordMap.has(String(w).toLowerCase())
    );
    const masteredWordsCount = masteredCoreList.length;
    const totalCoreWords = this.allLexiconWords.length;
    const diag = this.userState.diagnosticResult;
    const baseEn = diag ? diag.englishScore : 30;
    const baseAlgo = diag ? diag.algoScore : 55;

    // 1. Distinguish basic boilerplate/story words from high-trap algorithmic constraint terms
    const BASIC_BOILERPLATE_WORDS = new Set([
      "specification",
      "guaranteed",
      "occupies",
      "separated",
      "emergency",
      "toll",
      "bicycle",
      "waiting",
      "registration",
      "telefraud",
      "alumni",
      "voucher",
    ]);
    const highTrapTotal = Math.max(
      1,
      this.allLexiconWords.filter((w) => !BASIC_BOILERPLATE_WORDS.has(w.word)).length
    );
    const highTrapMastered = masteredCoreList.filter(
      (w) => !BASIC_BOILERPLATE_WORDS.has(w)
    ).length;

    // 2. Earned coding ability ONLY comes from verified Python 3 AC problems (weighted by PAT score & category breadth)
    let rawAcWeight = 0;
    const catCountMap = new Map();
    for (const pid of acSet) {
      const p = this.problemMap.get(pid);
      const sc = p?.score || 25;
      rawAcWeight += sc === 30 ? 0.95 : sc === 25 ? 0.72 : 0.48;
      if (p?.primaryCategory) {
        catCountMap.set(
          p.primaryCategory,
          (catCountMap.get(p.primaryCategory) || 0) + 1
        );
      }
    }
    let coveredCategories = 0;
    for (const cnt of catCountMap.values()) {
      if (cnt >= 2) coveredCategories += 1;
    }
    const verifiedAcBoost = Math.min(
      44,
      rawAcWeight + coveredCategories * 0.75
    );

    // 3. English reading score & misreading penalty:
    // Self-clicking vocabulary flashcards NEVER inflates predicted exam score without real AC problems or diagnostic re-test!
    const verifiedReadProgress = Math.min(45, acSet.size * 1.1);
    const englishEffectiveScore = Math.min(
      96,
      Math.round(
        baseEn +
          verifiedReadProgress +
          Math.min(12, (highTrapMastered / highTrapTotal) * 12)
      )
    );

    const rawEnPenalty = Math.max(0, (80 - baseEn) * 0.22);
    // Penalty reduction is strictly gated by actual solved English PAT problems (acSet.size)
    const unlockedEnRecovery = Math.min(
      rawEnPenalty,
      acSet.size * 0.45 +
        Math.min(acSet.size * 0.2, (highTrapMastered / highTrapTotal) * 5)
    );
    const effectiveEnPenalty = Math.max(0, rawEnPenalty - unlockedEnRecovery);

    let computedCurrent = Math.max(
      25,
      Math.min(
        96,
        Math.round(
          baseAlgo * 0.72 + 16 + verifiedAcBoost - effectiveEnPenalty
        )
      )
    );

    // Blend latest timed mock exam score if recorded in check-ins
    const recentMock = (this.userState.checkins || []).find(
      (c) => typeof c.mockScore === "number" && c.mockScore >= 0
    );
    if (recentMock) {
      computedCurrent = Math.round(
        computedCurrent * 0.65 + recentMock.mockScore * 0.35
      );
    }
    const currentPredictedScore = computedCurrent;

    // 4. Exam-day projection models remaining gap closure from remaining study hours (independent of flashcard clicks)
    const ceilingScore = 95;
    const remainingGap = Math.max(0, ceilingScore - currentPredictedScore);
    const closureRatio = 1 - Math.exp(-remainingHours / 72);
    const examDayPredictedScore = Math.min(
      96,
      Math.max(
        currentPredictedScore,
        Math.round(currentPredictedScore + remainingGap * closureRatio)
      )
    );

    const strengths = [];
    const algoGaps = [];
    const englishGaps = [];
    if (diag && Array.isArray(diag.details)) {
      const qMap = new Map(this.diagnostic.questions.map((q) => [q.id, q]));
      for (const d of diag.details) {
        const q = qMap.get(d.id);
        if (!q) continue;
        if (d.correct) strengths.push(q.subSkill);
        else if (q.dimension === "english") englishGaps.push(q.subSkill);
        else algoGaps.push(q.subSkill);
      }
    }

    const stageCurriculum = [
      {
        phase: "英语破冰 + 补齐缺口",
        focus: "Python3 快读底座 + 字符串与模拟送分题",
        enTask: "精背 tie-breaking / non-decreasing (<=) / exact None + 限时拆读 4 题",
        tplId: "tpl_io_guard",
        pids: ["1001", "1005", "1006", "1008"],
      },
      {
        phase: "英语破冰 + 补齐缺口",
        focus: "【摸底缺口①】静态链表平铺数组与孤立废节点过滤",
        enTask: "彻底区分 contiguous/consecutive（连续子段）与 subsequence + 链表术语",
        tplId: "tpl_static_list",
        pids: ["1032", "1052", "1074", "1097"],
      },
      {
        phase: "英语破冰 + 补齐缺口",
        focus: "【摸底缺口②】二叉树后序/前序+中序递归建树与层序遍历",
        enTask: "精背 postorder / inorder / level-order / zigzag / invert 树术语",
        tplId: "tpl_tree_build",
        pids: ["1020", "1086", "1102", "1127"],
      },
      {
        phase: "英语破冰 + 补齐缺口",
        focus: "多叉树 DFS/BFS 深度聚合与最近公共祖先 LCA",
        enTask: "精背 lowest common ancestor / pedigree / supply chain / leaf",
        tplId: "tpl_tree_build",
        pids: ["1004", "1053", "1079", "1151"],
      },
      {
        phase: "英语破冰 + 补齐缺口",
        focus: "第一阶段综合巩固（近届静态链表 + 字符串素数）",
        enTask: "限时 16 分钟无词典盲读 4 道真题并写出破平局与特判清单",
        tplId: "tpl_static_list",
        pids: ["1133", "1140", "1152", "1165"],
      },
      {
        phase: "50分中坚题全贯通",
        focus: "哈希表 dict / set / Counter 映射秒杀（占比第一 14.5%）",
        enTask: "精背 distinct / incompatible / broken keyboard / case-insensitive",
        tplId: "tpl_hash",
        pids: ["1041", "1050", "1084", "1149"],
      },
      {
        phase: "50分中坚题全贯通",
        focus: "多关键字元组排序与奥运并列排名 (1, 1, 3, 4)",
        enTask: "精读 1012/1025/1062 多级破平局原句与并列排名表述",
        tplId: "tpl_sorting",
        pids: ["1012", "1025", "1055", "1062"],
      },
      {
        phase: "50分中坚题全贯通",
        focus: "完全二叉树 CBT、二叉搜索树 BST 与堆路径判定",
        enTask: "精背 complete binary tree / mirror image / min-heap / percolate",
        tplId: "tpl_bst_avl_heap",
        pids: ["1043", "1064", "1147", "1155"],
      },
      {
        phase: "50分中坚题全贯通",
        focus: "AVL 平衡树旋转模板与红黑树递归校验",
        enTask: "精读 1066 AVL 与 1135 Red-Black Tree 英文定义",
        tplId: "tpl_bst_avl_heap",
        pids: ["1066", "1123", "1135", "1171"],
      },
      {
        phase: "50分中坚题全贯通",
        focus: "贪心排序、滑动窗口双指针与二分查找",
        enTask: "精背 upper bound / at least / no more than / radix",
        tplId: "tpl_greedy_bs",
        pids: ["1010", "1044", "1070", "1085"],
      },
      {
        phase: "图论与大数冲 90+ 攻坚",
        focus: "并查集连通分量 + 图性质判定（Clique / 哈密顿 / 拓扑 / 染色）",
        enTask: "精背 clique / maximal clique / Hamiltonian / topological / coloring",
        tplId: "tpl_dsu_graph_check",
        pids: ["1013", "1107", "1122", "1142"],
      },
      {
        phase: "图论与大数冲 90+ 攻坚",
        focus: "堆优化 Dijkstra 多标尺最短路 + DFS 回溯非最优子结构",
        enTask: "5 分钟快速拆解长题干图论双标尺权重词",
        tplId: "tpl_dijkstra",
        pids: ["1003", "1018", "1030", "1087"],
      },
      {
        phase: "图论与大数冲 90+ 攻坚",
        focus: "Python Fraction 有理数、树状数组 BIT 与 DFS 剪枝回溯",
        enTask: "精背 rational / numerator / denominator / werewolf / factor",
        tplId: "tpl_math_fraction",
        pids: ["1007", "1057", "1088", "1148"],
      },
      {
        phase: "全真 3h 限时套卷冲刺",
        focus: "全真限时闭卷模考 #1（1164–1167 整卷 180 分钟）",
        enTask: "开考前 15 分钟无词典通读 4 题并圈出破平局与特判词",
        tplId: "tpl_io_guard",
        pids: ["1164", "1165", "1166", "1167"],
      },
      {
        phase: "全真 3h 限时套卷冲刺",
        focus: "全真限时闭卷模考 #2（1168–1171 整卷 180 分钟）",
        enTask: "训练跳过冗余业务故事背景、直抓数学输入输出定义",
        tplId: "tpl_bst_avl_heap",
        pids: ["1168", "1169", "1170", "1171"],
      },
      {
        phase: "全真 3h 限时套卷冲刺",
        focus: "最新真题压轴模考 #3（1176–1179 全套最新真题）",
        enTask: "演练第 4 题压轴题前 20 分钟稳拿部分分策略",
        tplId: "tpl_dfs_backtrack",
        pids: ["1176", "1177", "1178", "1179"],
      },
      {
        phase: "考前封板与保温",
        focus: "4 大核心模板空白编辑器脱稿盲敲 + 错题清零",
        enTask: "20 分钟通览 8 大生死句式与无解特判词大小写清单",
        tplId: "tpl_dijkstra",
        pids: ["1146", "1154", "1173", "1175"],
      },
    ];

    const used = new Set(acSet);
    const fallbackPool = this.problems
      .filter((p) => !used.has(p.id))
      .sort((a, b) => Number(b.id) - Number(a.id));

    const schedule = [];
    const totalDays = Math.min(25, daysLeft);
    for (let i = 0; i < totalDays; i++) {
      const dObj = new Date(todayDate.getTime() + i * 86400000);
      const dateIso = dObj.toISOString().slice(0, 10);
      const tmplStage =
        stageCurriculum[Math.min(i, stageCurriculum.length - 1)];

      const dayPids = [];
      for (const pid of tmplStage.pids) {
        if (!used.has(pid) && this.problemMap.has(pid)) {
          dayPids.push(pid);
          used.add(pid);
        }
      }
      while (dayPids.length < 4 && fallbackPool.length > 0) {
        const cand = fallbackPool.shift();
        if (cand && !used.has(cand.id)) {
          dayPids.push(cand.id);
          used.add(cand.id);
        }
      }

      const h1 = Math.round(dailyHours * 0.25 * 10) / 10;
      const h2 = Math.round(dailyHours * 0.28 * 10) / 10;
      const h3 = Math.round(dailyHours * 0.33 * 10) / 10;
      const h4 = Math.max(0.5, Math.round((dailyHours - h1 - h2 - h3) * 10) / 10);

      schedule.push({
        dayIndex: i + 1,
        date: dateIso,
        phase: tmplStage.phase,
        englishTask: tmplStage.enTask,
        algoFocus: tmplStage.focus,
        templateId: tmplStage.tplId,
        problemIds: dayPids,
        milestone:
          dateIso === "2026-12-19"
            ? "今晚 23:59 冬考报名截止 + 完成 OMS 双机位自检"
            : undefined,
        blocks: [
          {
            slot: `时段 1 (${h1}h)`,
            title: "PAT 英语审题急救舱",
            task: tmplStage.enTask,
          },
          {
            slot: `时段 2 (${h2}h)`,
            title: "Python3 模板理解与脱稿盲敲",
            task: `精研并脱稿盲敲：${
              this.templateMap.get(tmplStage.tplId)?.title || tmplStage.focus
            }`,
          },
          {
            slot: `时段 3 (${h3}h)`,
            title: "真题限时连刷与沙箱实测",
            task: `按序独立完成 ${dayPids.join(", ")}（单题卡壳超 35m 看题解后重写）`,
          },
          {
            slot: `时段 4 (${h4}h)`,
            title: "卡常排雷与打卡归档",
            task: "核查快读/递归栈/边界特判，提交打卡自动重排后续计划",
          },
        ],
      });
    }

    return {
      today: todayStr,
      examDate: examDateStr,
      daysLeft,
      dailyHours,
      remainingHours,
      currentPredictedScore,
      examDayPredictedScore,
      hoursNeededFor85: 68,
      hoursNeededFor90: 94,
      hoursNeededFor95: 122,
      acCount: acSet.size,
      learningCount,
      masteredWordsCount,
      totalCoreWords,
      englishEffectiveScore,
      diagnosticSummary: { strengths, algoGaps, englishGaps },
      schedule,
    };
  }

  _ensureMissionBatch(plan) {
    const cur = this.userState.currentMission;
    if (
      cur &&
      Array.isArray(cur.wordKeys) &&
      cur.wordKeys.length > 0 &&
      Array.isArray(cur.problemIds) &&
      cur.problemIds.length > 0
    ) {
      return cur;
    }
    return this._createNextMissionBatch(plan, 1);
  }

  _createNextMissionBatch(plan, nextBatchIndex) {
    const mastered = new Set(this.userState.masteredWords || []);
    const unmasteredWords = this.allLexiconWords.filter(
      (w) => !mastered.has(w.word)
    );
    const chosenWords = (
      unmasteredWords.length >= 6
        ? unmasteredWords.slice(0, 6)
        : [
            ...unmasteredWords,
            ...this.allLexiconWords.filter((w) => mastered.has(w.word)),
          ].slice(0, 6)
    ).map((w) => w.word);

    const day0 = plan.schedule[0] || {
      algoFocus: "Python3 快读底座与高频真题",
      templateId: "tpl_io_guard",
      problemIds: ["1001", "1005", "1006", "1008"],
    };

    const sortedPids = [...day0.problemIds].sort((a, b) => {
      const pa = this.problemMap.get(a);
      const pb = this.problemMap.get(b);
      if ((pa?.score || 25) !== (pb?.score || 25)) {
        return (pa?.score || 25) - (pb?.score || 25);
      }
      return (pb?.passRate || 0) - (pa?.passRate || 0);
    });

    const batch = {
      batchIndex: nextBatchIndex,
      stageGoal: day0.algoFocus,
      wordKeys: chosenWords,
      sentenceIndex:
        (nextBatchIndex - 1) %
        this.englishAnalysis.sentencePatterns.length,
      templateId: day0.templateId || "tpl_io_guard",
      templateConfirmed: false,
      problemIds: sortedPids,
    };
    this.userState.currentMission = batch;
    this._saveState();
    return batch;
  }

  getTodayMission(plan) {
    const batch = this._ensureMissionBatch(plan);
    const mastered = new Set(this.userState.masteredWords || []);
    const recs = this.userState.problemRecords || {};
    const summaryMap = new Map(
      this.getSummaryProblems().map((p) => [p.id, p])
    );

    const words = batch.wordKeys
      .map((wk) => this.allLexiconWords.find((x) => x.word === wk))
      .filter(Boolean)
      .map((w) => ({
        ...w,
        isMastered: mastered.has(w.word),
      }));

    const problems = batch.problemIds
      .map((pid) => summaryMap.get(pid))
      .filter(Boolean)
      .map((p) => ({
        ...p,
        isSolved: recs[p.id]?.status === "ac_python",
      }));

    const tpl =
      this.templateMap.get(batch.templateId) ||
      this.algoAnalysis.pythonTemplates[0];
    const sentence =
      this.englishAnalysis.sentencePatterns[
        batch.sentenceIndex % this.englishAnalysis.sentencePatterns.length
      ];

    return {
      batchIndex: batch.batchIndex,
      stageGoal: batch.stageGoal,
      words,
      wordsDoneCount: words.filter((w) => w.isMastered).length,
      wordsTotalCount: words.length,
      sentence,
      template: tpl,
      templateConfirmed: Boolean(batch.templateConfirmed),
      problems,
      problemsDoneCount: problems.filter((p) => p.isSolved).length,
      problemsTotalCount: problems.length,
    };
  }

  getBootstrap() {
    const adaptivePlan = this.computeAdaptivePlan();
    const todayMission = this.getTodayMission(adaptivePlan);
    return {
      problems: this.getSummaryProblems(),
      algoAnalysis: this.algoAnalysis,
      englishAnalysis: this.englishAnalysis,
      diagnostic: this.diagnostic,
      userState: this.userState,
      adaptivePlan,
      todayMission,
    };
  }

  getProblemDetail(pid) {
    const p = this.problemMap.get(String(pid));
    if (!p) throw new Error(`未找到题号 ${pid}`);
    const tpl = this.templateMap.get(p.pythonTemplateId) || null;
    const userRecord = this.userState.problemRecords?.[p.id] || {
      status: "todo",
      draftCode: "",
      note: "",
    };
    return { problem: p, template: tpl, userRecord };
  }

  updateProgress(payload) {
    if (payload.toggleWord) {
      const coreEntry = this.coreWordMap.get(
        String(payload.toggleWord).toLowerCase()
      );
      if (coreEntry) {
        const w = coreEntry.word;
        const set = new Set(
          (this.userState.masteredWords || []).filter((x) =>
            this.coreWordMap.has(String(x).toLowerCase())
          )
        );
        if (set.has(w)) set.delete(w);
        else set.add(w);
        this.userState.masteredWords = Array.from(set);
      }
    }
    if (payload.toggleBookmark) {
      const w = String(payload.toggleBookmark).toLowerCase();
      const set = new Set(this.userState.bookmarkedWords || []);
      if (set.has(w)) set.delete(w);
      else set.add(w);
      this.userState.bookmarkedWords = Array.from(set);
    }
    if (payload.ttsSettings) {
      this.userState.ttsSettings = {
        ...DEFAULT_TTS_SETTINGS,
        ...(this.userState.ttsSettings || {}),
        ...payload.ttsSettings,
      };
    }
    if (payload.problemId) {
      const pid = String(payload.problemId);
      const prev = this.userState.problemRecords[pid] || {
        status: "todo",
        draftCode: "",
        note: "",
      };
      const nextTiming = payload.timing
        ? {
            readingSec: Math.max(0, Math.round(Number(payload.timing.readingSec) || 0)),
            analysisSec: Math.max(0, Math.round(Number(payload.timing.analysisSec) || 0)),
            codingSec: Math.max(0, Math.round(Number(payload.timing.codingSec) || 0)),
            updatedAt: new Date().toISOString(),
          }
        : prev.timing;
      this.userState.problemRecords[pid] = {
        status: payload.status ?? prev.status,
        draftCode:
          payload.draftCode !== undefined ? payload.draftCode : prev.draftCode,
        note: payload.note !== undefined ? payload.note : prev.note,
        ...(nextTiming ? { timing: nextTiming } : {}),
        updatedAt: new Date().toISOString(),
      };
    }
    if (payload.planSettings) {
      const ps = payload.planSettings;
      if (ps.examDate) this.userState.examDate = ps.examDate;
      if (ps.dailyHours) this.userState.dailyHours = Number(ps.dailyHours);
      if (ps.targetScore) this.userState.targetScore = Number(ps.targetScore);
      if (ps.activeBlocker) this.userState.activeBlocker = ps.activeBlocker;
    }
    this._saveState();
    const adaptivePlan = this.computeAdaptivePlan();
    return {
      problems: this.getSummaryProblems(),
      userState: this.userState,
      adaptivePlan,
      todayMission: this.getTodayMission(adaptivePlan),
    };
  }

  confirmTodayTemplate() {
    const plan = this.computeAdaptivePlan();
    const batch = this._ensureMissionBatch(plan);
    batch.templateConfirmed = true;
    this._saveState();
    return {
      userState: this.userState,
      adaptivePlan: plan,
      todayMission: this.getTodayMission(plan),
    };
  }

  completeMissionAndAdvance(payload) {
    const curBatch = this.userState.currentMission;
    const nextIdx = (curBatch?.batchIndex || 1) + 1;
    const recs = this.userState.problemRecords || {};
    const solvedInBatch = (curBatch?.problemIds || []).filter(
      (id) => recs[id]?.status === "ac_python"
    );

    this.userState.checkins.unshift({
      date: new Date().toISOString().slice(0, 10),
      hours: Number(payload?.hours) || this.userState.dailyHours || 8,
      solvedIds: solvedInBatch,
      mockScore:
        payload?.mockScore !== "" && payload?.mockScore !== undefined
          ? Number(payload.mockScore)
          : null,
      note: payload?.note || `完成第 ${nextIdx - 1} 关打卡`,
    });

    const plan = this.computeAdaptivePlan();
    this._createNextMissionBatch(plan, nextIdx);
    return {
      problems: this.getSummaryProblems(),
      userState: this.userState,
      adaptivePlan: plan,
      todayMission: this.getTodayMission(plan),
    };
  }

  submitDiagnostic(answers) {
    let enCorrect = 0;
    let enTotal = 0;
    let algoCorrect = 0;
    let algoTotal = 0;
    const details = [];

    for (const q of this.diagnostic.questions) {
      const picked = Number(answers[q.id]);
      const correct = picked === q.answerIndex;
      details.push({ id: q.id, picked, correct });
      if (q.dimension === "english") {
        enTotal++;
        if (correct) enCorrect++;
      } else {
        algoTotal++;
        if (correct) algoCorrect++;
      }
    }

    const englishScore = Math.round((enCorrect * 100) / Math.max(1, enTotal));
    const algoScore = Math.round((algoCorrect * 100) / Math.max(1, algoTotal));
    const totalScore = Math.round(englishScore * 0.45 + algoScore * 0.55);
    const tierLabel =
      totalScore >= 80
        ? "高阶冲榜段位（剑指 95~100 满分）"
        : englishScore < 60 && algoScore >= 60
          ? "英语急需破冰 · 算法底座良好"
          : "稳步进阶冲刺段位";

    this.userState.diagnosticResult = {
      totalScore,
      englishScore,
      algoScore,
      tierLabel,
      answers,
      details,
    };
    this._saveState();
    const adaptivePlan = this.computeAdaptivePlan();
    return {
      userState: this.userState,
      adaptivePlan,
      todayMission: this.getTodayMission(adaptivePlan),
    };
  }

  scanStaticWarnings(problem, code) {
    const warnings = [];
    if (/\binput\s*\(/.test(code) && problem.timeLimitMs <= 250) {
      warnings.push(
        `本题时限仅 ${problem.timeLimitMs}ms：检测到裸 input()，大数据量易触发 TLE 超时，建议改用 sys.stdin.read().split()。`
      );
    }
    if (
      /\bdef\s+\w+[\s\S]*recursion|dfs|build/i.test(code) &&
      !/setrecursionlimit/.test(code)
    ) {
      warnings.push(
        "检测到递归/DFS 写法但未设置 sys.setrecursionlimit(30000)，退化链状树/图易触发 RecursionError 非零返回 (NZEC)。"
      );
    }
    if (/\bround\s*\(/.test(code)) {
      warnings.push(
        "检测到 Python 内置 round()（银行家奇偶舍入 round(2.5)==2），PAT 四舍五入请改用 int(x + 0.5) 或格式化处理。"
      );
    }
    return warnings;
  }

  _execOneCase(tmpScript, stdinText, timeoutMs) {
    return new Promise((resolve) => {
      const start = performance.now();
      const child = spawn(this.pythonExe, ["-I", tmpScript], {
        windowsHide: true,
        stdio: ["pipe", "pipe", "pipe"],
      });

      let stdout = "";
      let stderr = "";
      let killedByTimeout = false;

      const timer = setTimeout(() => {
        killedByTimeout = true;
        child.kill();
      }, timeoutMs);

      child.stdout.on("data", (d) => {
        if (stdout.length < 250000) stdout += d.toString("utf8");
      });
      child.stderr.on("data", (d) => {
        if (stderr.length < 100000) stderr += d.toString("utf8");
      });

      child.on("close", (exitCode) => {
        clearTimeout(timer);
        const elapsedMs = Math.round(performance.now() - start);
        resolve({ exitCode, stdout, stderr, elapsedMs, killedByTimeout });
      });

      child.stdin.write(stdinText || "");
      child.stdin.end();
    });
  }

  async runPython({ problemId, code, customInput }) {
    const problem = this.problemMap.get(String(problemId));
    if (!problem) throw new Error(`未找到题目 ${problemId}`);
    const warnings = this.scanStaticWarnings(problem, code);

    const tmpFile = path.join(
      os.tmpdir(),
      `pat_solution_${problemId}_${Date.now()}.py`
    );
    fs.writeFileSync(tmpFile, code, "utf8");

    const normExact = (s) =>
      String(s || "")
        .replace(/\r\n/g, "\n")
        .replace(/\n+$/, "");
    const normLoose = (s) =>
      normExact(s)
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
        .join("\n");

    const timeoutCap = Math.max(2500, (problem.timeLimitMs || 400) * 4);
    const results = [];

    try {
      if (customInput && customInput.trim().length > 0) {
        const r = await this._execOneCase(tmpFile, customInput, timeoutCap);
        results.push({
          label: "自定义测试输入",
          verdict: r.killedByTimeout ? "TLE" : r.exitCode !== 0 ? "NZEC" : "DONE",
          elapsedMs: r.elapsedMs,
          actual: normExact(r.stdout),
          stderr: normExact(r.stderr),
        });
        return { mode: "custom", warnings, results };
      }

      for (const sc of problem.sampleCases || []) {
        const r = await this._execOneCase(tmpFile, sc.input, timeoutCap);
        const actual = normExact(r.stdout);
        const expected = normExact(sc.output);
        let verdict = "WA";
        if (r.killedByTimeout) verdict = "TLE";
        else if (r.exitCode !== 0) verdict = "NZEC";
        else if (actual === expected) verdict = "AC";
        else if (normLoose(actual) === normLoose(expected)) verdict = "PE";

        results.push({
          label: sc.label,
          verdict,
          elapsedMs: r.elapsedMs,
          actual,
          expected,
          stderr: normExact(r.stderr),
        });
      }
      return { mode: "samples", warnings, results };
    } finally {
      try {
        fs.unlinkSync(tmpFile);
      } catch {
        // ignore
      }
    }
  }
}

module.exports = { PatCoachEngine };
