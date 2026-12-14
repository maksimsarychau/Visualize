#!/usr/bin/env python3
"""Synthesize sentences-<lang>.json (hu or zh) with one engine -> <out>/<engine>-<voice>/<n>.wav + meta-<lang>-<engine>.json.
  synth_lang.py --lang hu|zh --engine piper|kokoro|xtts|say --out DIR [--models DIR]
Run kokoro/xtts with ~/tts-ru/venv-xtts/bin/python, piper with ~/tts-ru/venv-silero/bin/python."""
import argparse, json, os, subprocess, sys, time, wave
from pathlib import Path

ap = argparse.ArgumentParser()
ap.add_argument("--lang", required=True, choices=["hu", "zh"]); ap.add_argument("--engine", required=True)
ap.add_argument("--out", required=True); ap.add_argument("--models", default="~/tts-ru/models")
a = ap.parse_args()
S = json.loads((Path(__file__).parent / f"sentences-{a.lang}.json").read_text())
out, models = Path(a.out).expanduser(), Path(a.models).expanduser()
meta = {}

def dur(p):
    with wave.open(str(p)) as w: return w.getnframes() / w.getframerate()

def run(name, fn, warm=None):
    d = out / name; d.mkdir(parents=True, exist_ok=True)
    if warm: warm()
    rows = []
    for i, t in enumerate(S):
        p = d / f"{i}.wav"; t0 = time.perf_counter(); fn(t, p); el = time.perf_counter() - t0
        rows.append({"file": f"{name}/{i}.wav", "sec": el, "audio": dur(p)})
    meta[name] = rows; print(name, "rtf=%.3f" % (sum(r["sec"] for r in rows) / sum(r["audio"] for r in rows)), flush=True)

if a.engine == "piper":
    from piper import PiperVoice
    voices = {"hu": [("hu_HU", v) for v in ("anna", "berta", "imre")], "zh": [("zh_CN", "huayan")]}[a.lang]
    for loc, v in voices:
        voice = PiperVoice.load(str(models / "piper" / f"{loc}-{v}-medium.onnx"))
        def fn(t, p, voice=voice):
            with wave.open(str(p), "wb") as w: voice.synthesize_wav(t, w)
        run(f"piper-{v}", fn, warm=lambda fn=fn, v=v: fn(S[0][:12], out / f".warm-{v}.wav"))
elif a.engine == "kokoro":
    if a.lang != "zh": sys.exit("kokoro has no Hungarian voice")
    import numpy as np, soundfile as sf
    from kokoro import KPipeline
    pipe = KPipeline(lang_code="z", repo_id="hexgrad/Kokoro-82M")
    for spk in ["zf_xiaobei", "zf_xiaoni", "zf_xiaoxiao", "zf_xiaoyi", "zm_yunjian", "zm_yunxi"]:
        def fn(t, p, spk=spk):
            parts = [np.asarray(au) for _, _, au in pipe(t, voice=spk, speed=1.0)]
            sf.write(str(p), np.concatenate(parts), 24000, subtype="PCM_16")
        run(f"kokoro-{spk}", fn, warm=lambda fn=fn, spk=spk: fn("你好。", out / f".warm-{spk}.wav"))
elif a.engine == "xtts":
    os.environ.setdefault("COQUI_TOS_AGREED", "1")          # user accepted the Coqui Public Model License (non-commercial)
    os.environ.setdefault("TTS_HOME", str(models / "xtts"))
    from TTS.api import TTS
    tts = TTS("tts_models/multilingual/multi-dataset/xtts_v2", progress_bar=False).to("cpu")
    lang = {"hu": "hu", "zh": "zh-cn"}[a.lang]
    for spk in ["Claribel Dervla", "Gitta Nikolina", "Andrew Chipper"]:
        def fn(t, p, spk=spk): tts.tts_to_file(text=t, speaker=spk, language=lang, file_path=str(p))
        run("xtts-" + spk.split()[0].lower(), fn, warm=lambda fn=fn: fn(S[0][:12], out / ".warm-xtts.wav"))
elif a.engine == "say":
    voices = {"hu": ["Tünde"], "zh": ["Tingting", "Meijia"]}[a.lang]
    for v in voices:
        def fn(t, p, v=v):
            tmp = p.with_suffix(".aiff"); subprocess.run(["say", "-v", v, "-o", str(tmp), t], check=True)
            subprocess.run(["afconvert", "-f", "WAVE", "-d", "LEI16", str(tmp), str(p)], check=True); tmp.unlink()
        run(f"macos-{v.lower().replace('ü', 'u')}", fn)
else:
    sys.exit("unknown engine")
(out / f"meta-{a.lang}-{a.engine}.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1))
