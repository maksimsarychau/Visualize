#!/usr/bin/env python3
"""Round-trip intelligibility: transcribe every sample with Whisper and compute WER/CER against sentences[-hu|-zh].json (--lang). For zh the WER column is meaningless: read CER.
Lower is better. This measures whether the words are recognisable, NOT how natural the voice sounds.
  score.py --samples ~/tts-ru/samples [--lang ru|hu|zh]"""
import argparse, json, re
from pathlib import Path
import jiwer, mlx_whisper
from num2words import num2words

ap = argparse.ArgumentParser(); ap.add_argument("--samples", required=True); ap.add_argument("--model", default="mlx-community/whisper-large-v3-turbo"); ap.add_argument("--lang", default="ru", choices=["ru", "hu", "zh"])
a = ap.parse_args(); root = Path(a.samples).expanduser()
S = json.loads((Path(__file__).parent / ("sentences.json" if a.lang == "ru" else f"sentences-{a.lang}.json")).read_text())

def spell(d):
    try: return num2words(int(d), lang=a.lang)
    except NotImplementedError: return d                  # no number speller for this language: sentences are written without digits

def norm(t):
    t = re.sub(r"\d+", lambda m: spell(m.group()), t.lower().replace("ё", "е"))
    t = re.sub(r"\s+", " ", re.sub(r"[^\w\s]", " ", t)).strip()
    return t.replace(" ", "") if a.lang == "zh" else t      # Chinese has no spaces: score characters

refs = [norm(s) for s in S]; res = {}
for d in sorted(p for p in root.iterdir() if p.is_dir()):
    hyps = []
    for i in range(len(S)):
        r = mlx_whisper.transcribe(str(d / f"{i}.wav"), path_or_hf_repo=a.model, language=a.lang, temperature=0.0, condition_on_previous_text=False, initial_prompt="以下是普通话的句子，使用简体中文。" if a.lang == "zh" else None)
        hyps.append(norm(r["text"]))
    res[d.name] = {"wer": jiwer.wer(refs, hyps), "cer": jiwer.cer(refs, hyps), "hyps": hyps}
    print(f"{d.name:20s} WER {res[d.name]['wer']:.3f} CER {res[d.name]['cer']:.3f}", flush=True)
(root / "scores.json").write_text(json.dumps(res, ensure_ascii=False, indent=1))
