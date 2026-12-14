#!/usr/bin/env python3
"""Build <samples>/index.html: one row per voice with speed, WER/CER and audio players. Open it and listen.
  report.py --samples ~/tts-ru/samples"""
import argparse, html, json
from pathlib import Path

ap = argparse.ArgumentParser(); ap.add_argument("--samples", required=True); ap.add_argument("--lang", default="ru", choices=["ru", "hu", "zh"]); a = ap.parse_args()
root = Path(a.samples).expanduser()
S = json.loads((Path(__file__).parent / ("sentences.json" if a.lang == "ru" else f"sentences-{a.lang}.json")).read_text())
meta = {}
for f in root.glob("meta-*.json"): meta.update(json.loads(f.read_text()))
sc = json.loads((root / "scores.json").read_text()) if (root / "scores.json").exists() else {}
LIC = {"piper": "per-voice (check model card)", "silero": "CC BY-NC-SA 4.0 (non-commercial) - verify", "macos": "macOS system voice, local use", "kokoro": "Apache-2.0 (Kokoro-82M)", "xtts": "Coqui Public Model License (non-commercial)"}
rows = []
for name in sorted(meta):
    m = meta[name]; rtf = sum(r["sec"] for r in m) / sum(r["audio"] for r in m); s = sc.get(name, {})
    aud = "".join(f'<audio controls preload="none" src="{html.escape(r["file"])}" title="{i+1}"></audio>' for i, r in enumerate(m))
    lic = next((v for k, v in LIC.items() if name.startswith(k)), "")
    rows.append(f"<tr><td><b>{html.escape(name)}</b></td><td>{rtf:.3f}</td><td>{s.get('wer', float('nan')):.3f}</td><td>{s.get('cer', float('nan')):.3f}</td><td>{lic}</td><td>{aud}</td></tr>")
sents = "".join(f"<li>{html.escape(t)}</li>" for t in S)
(root / "index.html").write_text(f"""<!doctype html><meta charset=utf-8><title>{a.lang} TTS comparison</title>
<style>body{{font:14px system-ui;margin:2rem}}td,th{{padding:.3rem .6rem;border-bottom:1px solid #ccc;vertical-align:middle}}audio{{height:28px;width:120px}}</style>
<h1>{a.lang} TTS comparison</h1><p>RTF = synthesis time / audio time (lower is faster). WER/CER = Whisper round trip (lower is better; small sample, differences of one word are noise). <b>Naturalness: listen.</b></p>
<ol>{sents}</ol><table><tr><th>voice</th><th>RTF</th><th>WER</th><th>CER</th><th>licence</th><th>sentences 1-{len(S)}</th></tr>{''.join(rows)}</table>""")
print(root / "index.html")
