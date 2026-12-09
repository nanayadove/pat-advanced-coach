import asyncio
import json
import os
import sys
import edge_tts


async def synthesize_one(req: dict) -> dict:
    req_id = req.get("id")
    text = (req.get("text") or "").strip()
    voice = req.get("voice") or "en-US-JennyNeural"
    rate = req.get("rate") or "+0%"
    out_path = req.get("outPath")

    if not text or not out_path:
        return {"id": req_id, "ok": False, "error": "Missing text or outPath"}

    try:
        os.makedirs(os.path.dirname(out_path), exist_ok=True)
        communicate = edge_tts.Communicate(text=text, voice=voice, rate=rate)
        await communicate.save(out_path)
        if not os.path.exists(out_path) or os.path.getsize(out_path) == 0:
            return {"id": req_id, "ok": False, "error": "Empty audio output"}
        return {"id": req_id, "ok": True, "outPath": out_path}
    except Exception as exc:
        return {"id": req_id, "ok": False, "error": str(exc)}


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
