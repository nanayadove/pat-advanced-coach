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
let sharedAudioCtx: AudioContext | null = null;
let currentSource: AudioBufferSourceNode | null = null;
let currentHtmlAudio: HTMLAudioElement | null = null;
let sequenceAbortId = 0;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
    sharedAudioCtx = new Ctor();
  }
  return sharedAudioCtx;
}

function dataUrlToArrayBuffer(dataUrl: string): ArrayBuffer {
  const commaIdx = dataUrl.indexOf(",");
  const b64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes.buffer;
}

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
  if (currentSource) {
    try {
      currentSource.onended = null;
      currentSource.stop();
      currentSource.disconnect();
    } catch {
      // ignore already stopped
    }
    currentSource = null;
  }
  if (sharedAudioCtx && sharedAudioCtx.state === "suspended") {
    sharedAudioCtx.resume().catch(() => {});
  }
  if (currentHtmlAudio) {
    currentHtmlAudio.pause();
    currentHtmlAudio.src = "";
    currentHtmlAudio = null;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
  setState({ status: "idle", activeKey: null, progressText: "", error: null });
}

export function togglePauseSpeech() {
  if (currentSource && sharedAudioCtx) {
    if (state.status === "playing") {
      sharedAudioCtx.suspend().then(() => setState({ status: "paused" }));
    } else if (state.status === "paused") {
      sharedAudioCtx.resume().then(() => setState({ status: "playing" }));
    }
    return;
  }
  if (currentHtmlAudio) {
    if (state.status === "playing") {
      currentHtmlAudio.pause();
      setState({ status: "paused" });
    } else if (state.status === "paused") {
      currentHtmlAudio.play().catch(() => {});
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

async function playViaWebAudio(
  dataUrl: string,
  key: string,
  abortToken: number
): Promise<boolean> {
  const ctx = getAudioContext();
  if (!ctx) throw new Error("AudioContext unavailable");
  if (ctx.state === "suspended") {
    await ctx.resume();
  }
  const rawBuffer = dataUrlToArrayBuffer(dataUrl);
  const audioBuffer = await ctx.decodeAudioData(rawBuffer.slice(0));
  if (abortToken !== sequenceAbortId) return false;

  return await new Promise<boolean>((resolve) => {
    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    const gain = ctx.createGain();
    gain.gain.value = 1.0;
    source.connect(gain);
    gain.connect(ctx.destination);
    currentSource = source;

    setState({ status: "playing", activeKey: key });

    source.onended = () => {
      if (currentSource === source) currentSource = null;
      try {
        source.disconnect();
        gain.disconnect();
      } catch {
        // ignore
      }
      resolve(abortToken === sequenceAbortId);
    };

    source.start(0);
  });
}

async function playViaBlobAudioElement(
  dataUrl: string,
  key: string,
  abortToken: number
): Promise<boolean> {
  const buf = dataUrlToArrayBuffer(dataUrl);
  const mime = dataUrl.includes("audio/wav") ? "audio/wav" : "audio/mpeg";
  const blobUrl = URL.createObjectURL(new Blob([buf], { type: mime }));

  return await new Promise<boolean>((resolve) => {
    const audio = new Audio(blobUrl);
    currentHtmlAudio = audio;
    const cleanup = () => URL.revokeObjectURL(blobUrl);

    audio.onplay = () => {
      if (abortToken === sequenceAbortId) {
        setState({ status: "playing", activeKey: key });
      }
    };
    audio.onended = () => {
      cleanup();
      if (currentHtmlAudio === audio) currentHtmlAudio = null;
      resolve(abortToken === sequenceAbortId);
    };
    audio.onerror = () => {
      cleanup();
      if (currentHtmlAudio === audio) currentHtmlAudio = null;
      resolve(false);
    };
    audio.play().catch(() => {
      cleanup();
      if (currentHtmlAudio === audio) currentHtmlAudio = null;
      resolve(false);
    });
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

  // Prime AudioContext synchronously inside user-gesture stack
  const ctx = getAudioContext();
  if (ctx && ctx.state === "suspended") {
    ctx.resume().catch(() => {});
  }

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
      setState({ error: res.error || "语音合成失败" });
      return false;
    }

    try {
      return await playViaWebAudio(res.audioDataUrl, key, abortToken);
    } catch {
      return await playViaBlobAudioElement(res.audioDataUrl, key, abortToken);
    }
  } catch (err) {
    setState({ error: String(err) });
    return false;
  }
}

export async function speakText(
  text: string,
  key = "single",
  opts: { voice?: string; rate?: string } = {}
) {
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
