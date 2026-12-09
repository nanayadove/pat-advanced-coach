import asyncio
import json
import os
import subprocess
import sys
import edge_tts


def fallback_windows_sapi_wav(text: str, out_path: str) -> bool:
    """Offline fallback on Windows using System.Speech.Synthesis to WAV if offline."""
    if sys.platform != "win32":
        return False
    safe_text = text.replace("'", "''")
    safe_out = out_path.replace("'", "''")
    ps_cmd = (
        "Add-Type -AssemblyName System.Speech; "
        "$s = New-Object System.Speech.Synthesis.SpeechSynthesizer; "
        "foreach ($v in $s.GetInstalledVoices()) { "
        "  if ($v.VoiceInfo.Culture.Name -like 'en-*') { $s.SelectVoice($v.VoiceInfo.Name); break } "
        "}; "
        f"$s.SetOutputToWaveFile('{safe_out}'); "
        f"$s.Speak('{safe_text}'); "
        "$s.Dispose();"
    )
    try:
        subprocess.run(
            ["powershell", "-NoProfile", "-Command", ps_cmd],
            timeout=12,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            check=True,
        )
        return os.path.exists(out_path) and os.path.getsize(out_path) > 100
    except Exception:
        return False


async def synthesize_one(req: dict) -> dict:
    req_id = req.get("id")
    text = (req.get("text") or "").strip()
    voice = req.get("voice") or "en-US-JennyNeural"
    rate = req.get("rate") or "+0%"
    out_path = req.get("outPath")

    if not text or not out_path:
        return {"id": req_id, "ok": False, "error": "Missing text or outPath"}

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    try:
        communicate = edge_tts.Communicate(text=text, voice=voice, rate=rate)
        await communicate.save(out_path)
        if os.path.exists(out_path) and os.path.getsize(out_path) > 0:
            return {"id": req_id, "ok": True, "outPath": out_path, "engine": "edge-neural"}
    except Exception as exc:
        # Offline fallback to Windows native English voice WAV
        wav_path = os.path.splitext(out_path)[0] + ".wav"
        if fallback_windows_sapi_wav(text, wav_path):
            return {"id": req_id, "ok": True, "outPath": wav_path, "engine": "win-sapi"}
        return {"id": req_id, "ok": False, "error": str(exc)}

    return {"id": req_id, "ok": False, "error": "Empty audio output"}


async def main_loop():
    sys.stdout.write(json.dumps({"ready": True}) + "\n")
    sys.stdout.flush()

    loop = asyncio.get_event_loop()
    while True:
        line = await loop.run_in_executor(None, sys.stdin.readline)
        if not line:
            break
        line = line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
        except Exception as exc:
            sys.stdout.write(json.dumps({"id": None, "ok": False, "error": str(exc)}) + "\n")
            sys.stdout.flush()
            continue

        resp = await synthesize_one(req)
        sys.stdout.write(json.dumps(resp, ensure_ascii=False) + "\n")
        sys.stdout.flush()


if __name__ == "__main__":
    if sys.platform == "win32":
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    asyncio.run(main_loop())
