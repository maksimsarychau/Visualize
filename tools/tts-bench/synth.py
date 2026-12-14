#!/usr/bin/env python3
"""Synthesize tools/tts-bench/sentences.json with one engine; writes <out>/<engine>-<voice>/<n>.wav and meta.json.
  synth.py --engine piper|silero|say --out ~/tts-ru/samples [--models DIR]"""
import argparse, json, os, subprocess, sys, time, wave
from pathlib import Path

ap = argparse.ArgumentParser()
ap.add_argument("--engine", required=True); ap.add_argument("--out", required=True); ap.add_argument("--models", default="")
a = ap.parse_args()
S = json.loads((Path(__file__).parent / "sentences.json").read_text())
out, models = Path(a.out).expanduser(), Path(a.models).expanduser()
meta = {}

def dur(p):
    with wave.open(str(p)) as w: return w.getnframes() / w.getframerate()

def run(name, fn, warm=None):
    d = out / name; d.mkdir(parents=True, exist_ok=True)
    if warm: warm()                       # first call includes lazy init; exclude it from the speed figure
    rows = []
    for i, t in enumerate(S):
        p = d / f"{i}.wav"; t0 = time.perf_counter(); fn(t, p); el = time.perf_counter() - t0
        rows.append({"file": f"{name}/{i}.wav", "sec": el, "audio": dur(p)})
    meta[name] = rows; print(name, "rtf=%.3f" % (sum(r["sec"] for r in rows) / sum(r["audio"] for r in rows)), flush=True)

if a.engine == "piper":
    from piper import PiperVoice, SynthesisConfig
    for v in ["irina", "denis", "dmitri", "ruslan"]:
        voice = PiperVoice.load(str(models / f"ru_RU-{v}-medium.onnx"))
        def fn(t, p, voice=voice):
            with wave.open(str(p), "wb") as w: voice.synthesize_wav(t, w)
        run(f"piper-{v}", fn, warm=lambda fn=fn, v=v: fn("Проверка.", out / f".warm-{v}.wav"))
elif a.engine == "silero":
    import torch, soundfile as sf
    for ver in ["v4_ru", "v5_ru"]:
        m = torch.package.PackageImporter(str(models / f"{ver}.pt")).load_pickle("tts_models", "model"); m.to("cpu")
        for spk in m.speakers:
            if spk == "random": continue
            def fn(t, p, m=m, spk=spk):
                au = m.apply_tts(text=t, speaker=spk, sample_rate=48000, put_accent=True, put_yo=True)
                sf.write(str(p), au.numpy(), 48000, subtype="PCM_16")
            run(f"silero{ver[:2]}-{spk}", fn, warm=lambda fn=fn, ver=ver, spk=spk: fn("Проверка.", out / f".warm-{ver}-{spk}.wav"))
elif a.engine == "say":
    def fn(t, p):
        tmp = p.with_suffix(".aiff"); subprocess.run(["say", "-v", "Milena", "-o", str(tmp), t], check=True)
        subprocess.run(["afconvert", "-f", "WAVE", "-d", "LEI16", str(tmp), str(p)], check=True); tmp.unlink()
    run("macos-milena", fn)
elif a.engine == "xtts":
    os.environ.setdefault("COQUI_TOS_AGREED", "1")          # user accepted the Coqui Public Model License (non-commercial)
    os.environ.setdefault("TTS_HOME", str(models))
    from TTS.api import TTS
    tts = TTS("tts_models/multilingual/multi-dataset/xtts_v2", progress_bar=False).to("cpu")
    for spk in ["Claribel Dervla", "Gitta Nikolina", "Andrew Chipper"]:
        def fn(t, p, spk=spk): tts.tts_to_file(text=t, speaker=spk, language="ru", file_path=str(p))
        run("xtts-" + spk.split()[0].lower(), fn, warm=lambda fn=fn: fn("Проверка.", out / ".warm-xtts.wav"))
else:
    sys.exit("unknown engine")
mf = out / f"meta-{a.engine}.json"; mf.write_text(json.dumps(meta, ensure_ascii=False, indent=1))
