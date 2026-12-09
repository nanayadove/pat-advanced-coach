import { useSyncExternalStore } from "react";

export interface VoiceModelOption {
  id: string;
  label: string;
  shortLabel: string;
  desc: string;
}

export const VOICE_MODELS: VoiceModelOption[] = [
  {
    id: "en-US-JennyNeural",
    label: "Jenny · 美音清晰女声",
    shortLabel: "Jenny 美音女",
    desc: "吐字极其清晰，最适合 PAT 英文原题长句与规范段伴读",
  },
  {
    id: "en-US-AndrewMultilingualNeural",
    label: "Andrew · 美音自然男声",
    shortLabel: "Andrew 美音男",
    desc: "微软新一代多语种神经网络男声，支持中英混合朗读",
  },
  {
    id: "en-GB-SoniaNeural",
    label: "Sonia · 英音标准女声",
    shortLabel: "Sonia 英音女",
    desc: "纯正英式发音，适合单词音标精听与辨音记忆",
  },
  {
    id: "en-US-AriaNeural",
    label: "Aria · 美音轻快女声",
    shortLabel: "Aria 轻快女",
    desc: "节奏明快自然，适合闪卡快速过词与例句跟读",
  },
];

export const SPEECH_RATES = [
  { id: "-20%", label: "0.8x 慢速精听" },
  { id: "+0%", label: "1.0x 标准考场" },
  { id: "+20%", label: "1.2x 快速刷题" },
];

export interface TtsPlayerState {
  status: "idle" | "loading" | "playing" | "paused";
  activeKey: string | null;
  progressText: string;
  error: string | null;
}

let state: TtsPlayerState = {
  status: "idle",
  activeKey: null,
  progressText: "",
  error: null,
};

const listeners = new Set<() => void>();
let currentAudio: HTMLAudioElement | null = null;
let sequenceAbortId = 0;

function setState(patch: Partial<TtsPlayerState>) {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn());
}

export function subscribeTts(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getTtsSnapshot(): TtsPlayerState {
  return state;
}

export function useTtsState(): TtsPlayerState {
  return useSyncExternalStore(subscribeTts, getTtsSnapshot);
}

export function stopSpeech() {
  sequenceAbortId++;
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.src = "";
    currentAudio = null;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
  setState({ status: "idle", activeKey: null, progressText: "", error: null });
}

export function togglePauseSpeech() {
  if (currentAudio) {
    if (state.status === "playing") {
      currentAudio.pause();
      setState({ status: "paused" });
    } else if (state.status === "paused") {
      currentAudio.play().catch(() => {});
      setState({ status: "playing" });
    }
  }
}

function cleanSpeechText(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]+\)/g, " ")
    .replace(/\$\$([^$]+)\$\$/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/[#*_>~]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function playFallbackWebSpeech(text: string, key: string, abortToken: number): Promise<void> {
  return new Promise((resolve) => {
    if (!("speechSynthesis" in window)) {
      resolve();
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "en-US";
    utter.onstart = () => {
      if (abortToken === sequenceAbortId) {
        setState({ status: "playing", activeKey: key });
      }
    };
    utter.onend = () => resolve();
    utter.onerror = () => resolve();
    window.speechSynthesis.speak(utter);
  });
}

async function playOneInternal(
  rawText: string,
  key: string,
  opts: { voice?: string; rate?: string; progressText?: string },
  abortToken: number
): Promise<boolean> {
  const cleaned = cleanSpeechText(rawText);
  if (!cleaned) return true;

  setState({
    status: "loading",
    activeKey: key,
    progressText: opts.progressText || "",
    error: null,
  });

  try {
    const res = await window.patCoach.synthesizeSpeech({
      text: cleaned,
      voice: opts.voice,
      rate: opts.rate,
    });

    if (abortToken !== sequenceAbortId) return false;

    if (!res.ok || !res.audioDataUrl) {
      await playFallbackWebSpeech(cleaned, key, abortToken);
      return abortToken === sequenceAbortId;
    }

    return await new Promise<boolean>((resolve) => {
      const audio = new Audio(res.audioDataUrl);
      currentAudio = audio;
      audio.onplay = () => {
        if (abortToken === sequenceAbortId) {
          setState({ status: "playing", activeKey: key });
        }
      };
      audio.onended = () => {
        if (currentAudio === audio) currentAudio = null;
        resolve(abortToken === sequenceAbortId);
      };
      audio.onerror = () => {
        if (currentAudio === audio) currentAudio = null;
        resolve(abortToken === sequenceAbortId);
      };
      audio.play().catch(() => {
        if (currentAudio === audio) currentAudio = null;
        resolve(false);
      });
    });
  } catch {
    if (abortToken === sequenceAbortId) {
      await playFallbackWebSpeech(cleaned, key, abortToken);
    }
    return abortToken === sequenceAbortId;
  }
}

export async function speakText(
  text: string,
  key = "single",
  opts: { voice?: string; rate?: string } = {}
) {
  // Toggle stop if clicking the exact currently active item
  if (
    state.activeKey === key &&
    (state.status === "playing" || state.status === "loading")
  ) {
    stopSpeech();
    return;
  }

  stopSpeech();
  const token = sequenceAbortId;
  await playOneInternal(text, key, opts, token);
  if (token === sequenceAbortId) {
    setState({ status: "idle", activeKey: null, progressText: "" });
  }
}

export async function speakSequence(
  segments: { key: string; text: string }[],
  opts: { voice?: string; rate?: string } = {}
) {
  stopSpeech();
  const valid = segments.filter((s) => cleanSpeechText(s.text).length > 1);
  if (valid.length === 0) return;

  const token = sequenceAbortId;
  for (let i = 0; i < valid.length; i++) {
    if (token !== sequenceAbortId) return;
    const seg = valid[i];
    const cont = await playOneInternal(
      seg.text,
      seg.key,
      {
        ...opts,
        progressText: `第 ${i + 1} / ${valid.length} 段`,
      },
      token
    );
    if (!cont || token !== sequenceAbortId) return;
  }
  if (token === sequenceAbortId) {
    setState({ status: "idle", activeKey: null, progressText: "" });
  }
}
