"""Background Windows SAPI speech worker for non-blocking gesture readouts."""

from __future__ import annotations

import queue
import threading
from typing import Callable


class GestureSpeaker:
    """Speaks detected gesture phrases on a dedicated background COM thread."""

    def __init__(self, on_fallback: Callable[[str], None] | None = None) -> None:
        self._queue: queue.Queue[str | None] = queue.Queue(maxsize=4)
        self._muted = False
        self._on_fallback = on_fallback
        self._stop_event = threading.Event()
        self._thread = threading.Thread(target=self._run, name="jarvis-gesture-tts", daemon=True)
        self._thread.start()

    def set_muted(self, muted: bool) -> None:
        self._muted = bool(muted)

    def say(self, text: str) -> None:
        """Queues a short gesture readout, dropping older stale phrases if busy."""
        phrase = text.strip()
        if not phrase or self._muted or self._stop_event.is_set():
            return
        while self._queue.full():
            try:
                self._queue.get_nowait()
            except queue.Empty:
                break
        try:
            self._queue.put_nowait(phrase)
        except queue.Full:
            pass

    def close(self) -> None:
        self._stop_event.set()
        try:
            while not self._queue.empty():
                self._queue.get_nowait()
        except queue.Empty:
            pass
        try:
            self._queue.put_nowait(None)
        except queue.Full:
            pass
        self._thread.join(timeout=1.5)

    def _run(self) -> None:
        speaker = None
        com_ready = False
        try:
            import pythoncom  # type: ignore[import-not-found]
            import win32com.client  # type: ignore[import-not-found]

            pythoncom.CoInitialize()
            com_ready = True
            speaker = win32com.client.Dispatch("SAPI.SpVoice")
            speaker.Rate = 1
        except Exception:
            speaker = None

        try:
            while not self._stop_event.is_set():
                text = self._queue.get()
                if text is None or self._stop_event.is_set():
                    break
                if self._muted:
                    continue
                if speaker is not None:
                    try:
                        # SVSFlagsAsync (1) | SVSFPurgeBeforeSpeak (2) keeps readouts responsive.
                        speaker.Speak(text, 3)
                        continue
                    except Exception:
                        pass
                if self._on_fallback is not None:
                    self._on_fallback(text)
        finally:
            if com_ready:
                try:
                    import pythoncom  # type: ignore[import-not-found]

                    pythoncom.CoUninitialize()
                except Exception:
                    pass
