"""Persistent offline local Whisper STT worker for J.A.R.V.I.S. (zero API keys)."""

from __future__ import annotations

import argparse
import base64
import io
import json
import os
from pathlib import Path
import sys
import tempfile

os.environ.setdefault("HF_HUB_DISABLE_TELEMETRY", "1")
os.environ.setdefault("HF_HOME", str(Path(tempfile.gettempdir()) / "jarvis_hf_cache"))

from faster_whisper import WhisperModel


def emit(payload: dict[str, object]) -> None:
    sys.stdout.write(json.dumps(payload) + "\n")
    sys.stdout.flush()


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="J.A.R.V.I.S. offline Whisper STT worker")
    parser.add_argument(
        "--model",
        type=str,
        default="tiny.en",
        help="Whisper model size/name (default: tiny.en)",
    )
    parser.add_argument(
        "--model-dir",
        type=str,
        default=str(Path(__file__).resolve().parent / "models" / "whisper"),
        help="Writable directory to cache Whisper model weights",
    )
    parser.add_argument(
        "--self-test",
        action="store_true",
        help="Verify faster-whisper runtime and exit",
    )
    return parser.parse_args(argv)


def main(args: argparse.Namespace) -> int:
    model_dir = Path(args.model_dir)
    model_dir.mkdir(parents=True, exist_ok=True)

    if args.self_test:
        emit({"ok": True, "model": args.model, "modelDir": str(model_dir)})
        return 0

    try:
        try:
            model = WhisperModel(
                args.model,
                device="cpu",
                compute_type="int8",
                download_root=str(model_dir),
                local_files_only=True,
                cpu_threads=max(2, min(4, os.cpu_count() or 4)),
            )
        except Exception:
            model = WhisperModel(
                args.model,
                device="cpu",
                compute_type="int8",
                download_root=str(model_dir),
                local_files_only=False,
                cpu_threads=max(2, min(4, os.cpu_count() or 4)),
            )
    except Exception as exc:
        emit({"event": "error", "error": f"Failed to load local Whisper model: {exc}"})
        return 1

    emit({"event": "ready", "model": args.model})

    while True:
        line = sys.stdin.readline()
        if not line:
            break
        raw = line.strip()
        if not raw:
            continue
        if raw.lower() in {"quit", "exit", "stop"}:
            break

        req_id = ""
        try:
            req = json.loads(raw)
            req_id = str(req.get("id") or "")
            audio_b64 = str(req.get("audioBase64") or "")
            lang_raw = str(req.get("lang") or "en").split("-")[0].strip().lower()
            language = None if (not lang_raw or args.model.endswith(".en")) else lang_raw

            if not audio_b64:
                emit({"id": req_id, "ok": False, "error": "Empty audio payload."})
                continue

            audio_bytes = base64.b64decode(audio_b64)
            audio_stream = io.BytesIO(audio_bytes)
            segments, _ = model.transcribe(
                audio_stream,
                beam_size=1,
                best_of=1,
                vad_filter=False,
                condition_on_previous_text=False,
                no_speech_threshold=0.65,
                without_timestamps=True,
                language=language,
            )
            text = " ".join(seg.text.strip() for seg in segments if seg.text).strip()
            emit({"id": req_id, "ok": True, "text": text})
        except Exception as exc:
            emit({"id": req_id, "ok": False, "error": str(exc)})

    return 0


if __name__ == "__main__":
    raise SystemExit(main(parse_args()))
