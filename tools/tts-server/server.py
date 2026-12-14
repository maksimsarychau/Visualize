#!/usr/bin/env python3
"""Local OpenAI-compatible speech server for Visualize (POST /v1/audio/speech -> WAV).

Engines: piper (ONNX, any language: ru, hu, zh ...), silero v5 (Russian; torch.package pickle: load only the file you downloaded
from models.silero.ai), kokoro (Chinese Mandarin voices zf_*/zm_*; needs `kokoro` + `misaki[zh]`, Python < 3.13) and say (macOS system voices).
Voices: piper-ruslan, piper-berta (hu), piper-huayan (zh) / silero-xenia / kokoro-zf_xiaoyi / say-tunde ... (a bare name means piper).
POST /v1/pinyin {"text": "你好"} -> {"pinyin": "nǐ hǎo"} (needs `pypinyin`). Binds to 127.0.0.1 only. See docs/local-russian-voice.md.

  TTS_MODELS=~/tts-ru/models python server.py --port 8880   # expects <dir>/piper/<locale>-<name>-medium.onnx and <dir>/silero/v5_ru.pt
  curl -s localhost:8880/v1/audio/speech -d '{"input":"Привет","voice":"silero-xenia"}' -o out.wav
"""
import argparse, io, json, os, re, subprocess, sys, tempfile, threading, wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

VOICE_RE = re.compile(r"^[A-Za-z0-9_-]{1,40}$")  # no path separators: voice names map to filenames
_voices, _lock = {}, threading.Lock()
_silero = None


def piper_files(models: Path, name: str):
    return sorted(models.glob(f"*-{name}-medium.onnx"))  # <locale>-<name>-medium.onnx; names are unique across locales


def load_piper(models: Path, name: str):
    from piper import PiperVoice
    with _lock:
        if name not in _voices:
            found = piper_files(models, name)
            if not found:
                raise FileNotFoundError(f"voice '{name}' not found in {models}")
            _voices[name] = PiperVoice.load(str(found[0]))
        return _voices[name]


def wav_bytes(pcm, rate: int) -> bytes:
    import numpy as np
    data = (np.clip(pcm, -1, 1) * 32767).astype("<i2")
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate); w.writeframes(data.tobytes())
    return buf.getvalue()


_kokoro = {}


def synth_kokoro(text: str, voice: str, speed: float) -> bytes:
    """Kokoro-82M Chinese voices (zf_xiaoyi, zm_yunjian ...). Works offline once the weights are in the Hugging Face cache."""
    if not re.match(r"^z[fm]_[a-z]+$", voice):
        raise FileNotFoundError(f"kokoro voice '{voice}' not supported here (Mandarin voices zf_*/zm_* only)")
    import numpy as np
    with _lock:
        if "z" not in _kokoro:
            if not os.environ.get("TTS_ALLOW_DOWNLOAD"):
                os.environ["HF_HUB_OFFLINE"] = "1"  # weights are cached: never phone home at synthesis time
            from kokoro import KPipeline
            _kokoro["z"] = KPipeline(lang_code="z", repo_id="hexgrad/Kokoro-82M")
        parts = [np.asarray(au) for _, _, au in _kokoro["z"](text, voice=voice, speed=max(0.5, min(2.0, speed)))]
    if not parts:
        raise ValueError("kokoro produced no audio")
    return wav_bytes(np.concatenate(parts), 24000)


SAY_VOICES = {"tunde": "Tünde", "tingting": "Tingting", "meijia": "Meijia", "sinji": "Sinji", "milena": "Milena"}


def synth_say(text: str, name: str) -> bytes:
    """macOS system voices (fixed allow-list; the text goes through a temp file, never through a shell)."""
    if sys.platform != "darwin" or name not in SAY_VOICES:
        raise FileNotFoundError(f"say voice '{name}' not available (macOS only: {', '.join(SAY_VOICES)})")
    with tempfile.TemporaryDirectory() as d:
        aiff, wav = os.path.join(d, "o.aiff"), os.path.join(d, "o.wav")
        subprocess.run(["say", "-v", SAY_VOICES[name], "-o", aiff, "--", text], check=True, timeout=120)
        subprocess.run(["afconvert", "-f", "WAVE", "-d", "LEI16@22050", aiff, wav], check=True, timeout=60)
        return open(wav, "rb").read()


def pinyin_of(text: str) -> str:
    from pypinyin import Style, lazy_pinyin
    return " ".join(t for t in lazy_pinyin(text, style=Style.TONE) if any(c.isalnum() for c in t))  # drop punctuation tokens


def synth_silero(models: Path, text: str, speaker: str) -> bytes:
    """Silero has no speed control; the `speed` request field is ignored for it."""
    global _silero
    import numpy as np
    with _lock:
        if _silero is None:
            import torch
            path = models / "silero" / "v5_ru.pt"
            if not path.is_file():
                raise FileNotFoundError(f"silero model not found: {path}")
            _silero = torch.package.PackageImporter(str(path)).load_pickle("tts_models", "model")
            _silero.to("cpu")
        if speaker not in _silero.speakers or speaker == "random":
            raise FileNotFoundError(f"silero speaker '{speaker}' not found: {', '.join(_silero.speakers)}")
        au = _silero.apply_tts(text=text, speaker=speaker, sample_rate=48000, put_accent=True, put_yo=True)
    return wav_bytes(au.numpy(), 48000)


def synthesize(models: Path, text: str, voice: str, speed: float) -> bytes:
    engine, _, name = voice.partition("-")
    if engine == "silero":
        return synth_silero(models, text, name)
    if engine == "kokoro":
        return synth_kokoro(text, name, speed)
    if engine == "say":
        return synth_say(text, name)
    if engine == "piper":
        voice = name
    return synth_piper(models / "piper", text, voice, speed)


def synth_piper(models: Path, text: str, voice: str, speed: float) -> bytes:
    from piper import SynthesisConfig
    v = load_piper(models, voice)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        v.synthesize_wav(text, w, syn_config=SynthesisConfig(length_scale=1.0 / max(0.5, min(2.0, speed))))
    return buf.getvalue()


def make_handler(models: Path, default_voice: str):
    class H(BaseHTTPRequestHandler):
        def _send(self, code, body: bytes, ctype="application/json"):
            self.send_response(code); self.send_header("content-type", ctype)
            self.send_header("content-length", str(len(body))); self.end_headers(); self.wfile.write(body)

        def do_GET(self):
            if self.path in ("/health", "/v1/models"):
                names = sorted("piper-" + p.name.split("-")[1] for p in (models / "piper").glob("*-*-medium.onnx")) + [("silero-" + n) for n in ("aidar", "baya", "kseniya", "xenia", "eugene") if (models / "silero" / "v5_ru.pt").is_file()]
                self._send(200, json.dumps({"ok": True, "voices": names}).encode())
            else:
                self._send(404, b'{"error":"not found"}')

        def do_POST(self):
            if self.path == "/v1/pinyin":
                try:
                    n = int(self.headers.get("content-length", "0"))
                    if n > 200_000:
                        return self._send(413, b'{"error":"input too large"}')
                    text = str(json.loads(self.rfile.read(n) or b"{}").get("text", ""))
                    return self._send(200, json.dumps({"pinyin": pinyin_of(text)}, ensure_ascii=False).encode())
                except ImportError:
                    return self._send(501, b'{"error":"pypinyin is not installed"}')
                except Exception as e:  # noqa: BLE001
                    return self._send(500, json.dumps({"error": f"{type(e).__name__}: {e}"}).encode())
            if self.path != "/v1/audio/speech":
                return self._send(404, b'{"error":"not found"}')
            try:
                n = int(self.headers.get("content-length", "0"))
                if n > 200_000:
                    return self._send(413, b'{"error":"input too large"}')
                req = json.loads(self.rfile.read(n) or b"{}")
                text = str(req.get("input", "")).strip()
                voice = str(req.get("voice") or default_voice)
                if not text or not VOICE_RE.match(voice):
                    return self._send(400, b'{"error":"need non-empty input and a valid voice"}')
                wav = synthesize(models, text, voice, float(req.get("speed", 1.0)))
                self._send(200, wav, "audio/wav")
            except FileNotFoundError as e:
                self._send(404, json.dumps({"error": str(e)}).encode())
            except Exception as e:  # noqa: BLE001
                self._send(500, json.dumps({"error": f"{type(e).__name__}: {e}"}).encode())

        def log_message(self, *a):  # keep narration text out of logs
            pass
    return H


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8880)
    ap.add_argument("--models", default=os.environ.get("TTS_MODELS", "models"))
    ap.add_argument("--voice", default="piper-ruslan")
    a = ap.parse_args()
    srv = ThreadingHTTPServer(("127.0.0.1", a.port), make_handler(Path(a.models).expanduser(), a.voice))
    print(f"tts-server on http://127.0.0.1:{a.port}/v1 (models: {a.models})", flush=True)
    srv.serve_forever()
