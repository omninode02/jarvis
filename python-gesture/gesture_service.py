"""Background Python camera + MediaPipe hand-gesture sidecar for J.A.R.V.I.S."""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import sys
import tempfile
import threading
import time
import urllib.request

# Point Matplotlib cache to a writable directory before importing mediapipe.
os.environ.setdefault("MPLCONFIGDIR", str(Path(tempfile.gettempdir()) / "jarvis_mplconfig"))

import cv2
import mediapipe as mp
from mediapipe.tasks import python as mp_python
from mediapipe.tasks.python import vision

from gesture_detector import GestureEvent, GestureStateMachine
from tts_speaker import GestureSpeaker
import win_actions

MODEL_URL = (
    "https://storage.googleapis.com/mediapipe-models/hand_landmarker/"
    "hand_landmarker/float16/latest/hand_landmarker.task"
)
DEFAULT_MODEL_PATH = Path(__file__).resolve().parent / "models" / "hand_landmarker.task"


def emit(event: str, **payload: object) -> None:
    """Writes one NDJSON control/telemetry line to stdout and flushes immediately."""
    record = {"event": event, "ts": round(time.time(), 3), **payload}
    sys.stdout.write(json.dumps(record) + "\n")
    sys.stdout.flush()


def ensure_model(model_path: Path) -> Path:
    """Ensures the MediaPipe hand_landmarker.task model bundle exists locally."""
    if model_path.is_file() and model_path.stat().st_size > 0:
        return model_path
    model_path.parent.mkdir(parents=True, exist_ok=True)
    emit("status", message="Downloading hand landmark model...")
    urllib.request.urlretrieve(MODEL_URL, str(model_path))
    return model_path


def prompt_camera_permission(preapproved: bool) -> bool:
    """Asks the operator for explicit camera permission when running interactively."""
    if preapproved:
        return True
    if not sys.stdin.isatty():
        return False
    sys.stdout.write("Allow J.A.R.V.I.S. to access your camera for hand-gesture control? [y/N]: ")
    sys.stdout.flush()
    answer = sys.stdin.readline().strip().lower()
    return answer in {"y", "yes"}


def open_camera(camera_index: int) -> cv2.VideoCapture | None:
    """Opens the webcam using DirectShow on Windows with a default-backend fallback."""
    backends = [cv2.CAP_DSHOW, cv2.CAP_ANY] if sys.platform == "win32" else [cv2.CAP_ANY]
    for backend in backends:
        cap = cv2.VideoCapture(camera_index, backend)
        if cap.isOpened():
            cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
            cap.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
            cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)
            ok, _ = cap.read()
            if ok:
                return cap
        cap.release()
    return None


def dispatch_action(
    event: GestureEvent,
    speaker: GestureSpeaker | None,
    dry_run: bool,
) -> None:
    """Executes the OS/app action and speaks the gesture readout."""
    detail: dict[str, object] = {}

    if not dry_run:
        if event.action == "move_cursor" and event.x is not None and event.y is not None:
            px, py = win_actions.move_cursor_norm(event.x, event.y)
            detail["cursor"] = [px, py]
        elif event.action == "click":
            win_actions.left_click()
        elif event.action == "drag_start":
            if event.x is not None and event.y is not None:
                win_actions.move_cursor_norm(event.x, event.y)
            win_actions.mouse_down()
        elif event.action == "drag_move" and event.x is not None and event.y is not None:
            px, py = win_actions.move_cursor_norm(event.x, event.y)
            detail["cursor"] = [px, py]
        elif event.action == "drag_end":
            win_actions.mouse_up()
        elif event.action == "right_click":
            win_actions.right_click()
        elif event.action == "scroll" and event.delta_y is not None:
            wheel = win_actions.scroll_vertical(event.delta_y)
            detail["wheel"] = wheel
        elif event.action == "media_play_pause":
            win_actions.media_play_pause()
        elif event.action == "volume_up":
            win_actions.volume_step(True)
        elif event.action == "volume_down":
            win_actions.volume_step(False)
        elif event.action == "switch_window_next":
            win_actions.switch_window(True)
        elif event.action == "switch_window_prev":
            win_actions.switch_window(False)
        elif event.action == "toggle_desktop":
            win_actions.toggle_desktop()
        elif event.action == "close_window":
            closed, target = win_actions.close_active_window()
            detail["closed"] = closed
            detail["window"] = target

    if event.speech and speaker is not None:
        speaker.say(event.speech)

    # Emit cursor/drag_move updates less noisily than discrete actions; discrete actions always emit.
    if event.action not in {"move_cursor", "drag_move"} or event.speech is not None:
        emit(
            "gesture",
            action=event.action,
            label=event.label,
            speech=event.speech,
            **detail,
        )


def start_stdin_listener(
    stop_event: threading.Event,
    paused_flag: list[bool],
    preview_flag: list[bool],
    speaker: GestureSpeaker | None,
) -> None:
    """Reads simple NDJSON/text commands from Electron stdin without blocking the video loop."""

    def _listen() -> None:
        while not stop_event.is_set():
            line = sys.stdin.readline()
            if not line:
                stop_event.set()
                break
            cmd = line.strip().lower()
            if cmd in {"stop", "quit", "exit"}:
                stop_event.set()
                break
            if cmd == "pause":
                paused_flag[0] = True
                emit("status", paused=True)
            elif cmd == "resume":
                paused_flag[0] = False
                emit("status", paused=False)
            elif cmd == "preview_on":
                preview_flag[0] = True
                emit("status", preview=True)
            elif cmd == "preview_off":
                preview_flag[0] = False
                emit("status", preview=False)
            elif cmd == "mute" and speaker is not None:
                speaker.set_muted(True)
                emit("status", muted=True)
            elif cmd == "unmute" and speaker is not None:
                speaker.set_muted(False)
                emit("status", muted=False)

    thread = threading.Thread(target=_listen, name="jarvis-gesture-stdin", daemon=True)
    thread.start()


def run_service(args: argparse.Namespace) -> int:
    """Runs the background camera hand-gesture recognition loop."""
    if not prompt_camera_permission(args.permission_granted):
        emit(
            "error",
            code="camera_permission_denied",
            message="Camera permission was denied by the user.",
        )
        return 2

    speaker = (
        None
        if args.no_tts
        else GestureSpeaker(on_fallback=lambda text: emit("speak", text=text))
    )
    cap: cv2.VideoCapture | None = None
    landmarker: vision.HandLandmarker | None = None
    stop_event = threading.Event()
    paused_flag = [False]
    preview_flag = [bool(args.preview)]
    was_preview = preview_flag[0]
    start_stdin_listener(stop_event, paused_flag, preview_flag, speaker)

    try:
        model_path = ensure_model(Path(args.model))
        cap = open_camera(args.camera)
        if cap is None:
            msg = (
                "Could not open camera. Verify a webcam is connected and Windows "
                "Settings -> Privacy & security -> Camera allows desktop apps."
            )
            emit("error", code="camera_unavailable", message=msg)
            if speaker is not None:
                speaker.say("Camera unavailable. Please check Windows camera permission.")
            return 3

        options = vision.HandLandmarkerOptions(
            base_options=mp_python.BaseOptions(model_asset_path=str(model_path)),
            running_mode=vision.RunningMode.VIDEO,
            num_hands=1,
            min_hand_detection_confidence=0.6,
            min_hand_presence_confidence=0.6,
            min_tracking_confidence=0.6,
        )
        landmarker = vision.HandLandmarker.create_from_options(options)
        machine = GestureStateMachine()

        emit("ready", camera=args.camera, mode="background_tts")
        if speaker is not None:
            speaker.say("Hand gesture vision online.")

        frame_interval = 1.0 / max(args.fps, 5)
        last_ts_ms = 0

        while not stop_event.is_set():
            loop_start = time.monotonic()
            if paused_flag[0]:
                time.sleep(0.08)
                continue

            ok, frame = cap.read()
            if not ok or frame is None:
                time.sleep(0.05)
                continue

            rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
            ts_ms = max(last_ts_ms + 1, int(time.monotonic() * 1000))
            last_ts_ms = ts_ms

            result = landmarker.detect_for_video(mp_image, ts_ms)
            landmarks = result.hand_landmarks[0] if result.hand_landmarks else None
            emitted = machine.update(landmarks, time.monotonic())
            for gesture_event in emitted:
                dispatch_action(gesture_event, speaker, args.dry_run_actions)

            if preview_flag[0]:
                was_preview = True
                vis = cv2.flip(frame, 1)
                h, w = vis.shape[:2]
                if landmarks:
                    connections = (
                        (0, 1), (1, 2), (2, 3), (3, 4),
                        (0, 5), (5, 6), (6, 7), (7, 8),
                        (0, 9), (9, 10), (10, 11), (11, 12),
                        (0, 13), (13, 14), (14, 15), (15, 16),
                        (0, 17), (17, 18), (18, 19), (19, 20),
                        (5, 9), (9, 13), (13, 17),
                    )
                    pts_px = [(int((1.0 - lm.x) * w), int(lm.y * h)) for lm in landmarks]
                    for a, b in connections:
                        cv2.line(vis, pts_px[a], pts_px[b], (14, 165, 233), 2)
                    for idx, (cx, cy) in enumerate(pts_px):
                        color = (52, 211, 153) if idx in {4, 8, 12, 16, 20} else (34, 211, 238)
                        cv2.circle(vis, (cx, cy), 5 if idx in {4, 8, 12, 16, 20} else 3, color, -1)
                label_text = emitted[-1].label if emitted else "Tracking..."
                cv2.putText(
                    vis,
                    label_text,
                    (14, 30),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.75,
                    (34, 211, 238),
                    2,
                )
                cv2.imshow("J.A.R.V.I.S. Hand Vision", vis)
                if (cv2.waitKey(1) & 0xFF) == 27:
                    preview_flag[0] = False
                    was_preview = False
                    cv2.destroyAllWindows()
            elif was_preview:
                was_preview = False
                cv2.destroyAllWindows()

            elapsed = time.monotonic() - loop_start
            if elapsed < frame_interval:
                time.sleep(frame_interval - elapsed)

        return 0
    finally:
        stop_event.set()
        if not args.dry_run_actions:
            try:
                win_actions.mouse_up()
            except Exception:
                pass
        if landmarker is not None:
            landmarker.close()
        if cap is not None:
            cap.release()
        if speaker is not None:
            speaker.close()
        if preview_flag[0]:
            cv2.destroyAllWindows()
        emit("stopped")


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="J.A.R.V.I.S. Python hand-gesture sidecar")
    parser.add_argument("--camera", type=int, default=0, help="Camera device index (default: 0)")
    parser.add_argument(
        "--model",
        type=str,
        default=str(DEFAULT_MODEL_PATH),
        help="Path to MediaPipe hand_landmarker.task model bundle",
    )
    parser.add_argument("--fps", type=int, default=30, help="Target processing frame rate")
    parser.add_argument(
        "--permission-granted",
        action="store_true",
        help="Indicates Electron or caller already obtained explicit camera consent",
    )
    parser.add_argument(
        "--preview",
        action="store_true",
        help="Show a mirrored calibration window with hand landmarks",
    )
    parser.add_argument("--no-tts", action="store_true", help="Disable spoken gesture readouts")
    parser.add_argument(
        "--self-test",
        action="store_true",
        help="Run a non-destructive gesture simulator & dependency check and print JSON",
    )
    parser.add_argument(
        "--skip-camera-check",
        action="store_true",
        help="Skip probing the webcam during --self-test (used when sidecar already owns the camera)",
    )
    parser.add_argument(
        "--dry-run-actions",
        action="store_true",
        help="Detect and log gestures without sending Windows mouse/keyboard/close events",
    )
    return parser.parse_args(argv)


def _sim_hand(
    *,
    thumb_open: bool = False,
    index_open: bool = False,
    middle_open: bool = False,
    ring_open: bool = False,
    pinky_open: bool = False,
    pinch: bool = False,
    y_shift: float = 0.0,
    x_shift: float = 0.0,
) -> list[object]:
    """Builds a synthetic 21-point normalized hand for non-destructive self-testing."""
    from dataclasses import dataclass

    @dataclass
    class _Pt:
        x: float
        y: float

    pts = [_Pt(0.5, 0.8)] * 21
    pts[0] = _Pt(0.50 + x_shift, 0.80 + y_shift)
    pts[1] = _Pt(0.43 + x_shift, 0.74 + y_shift)
    pts[2] = _Pt(0.39 + x_shift, 0.68 + y_shift)
    pts[3] = _Pt(0.36 + x_shift, 0.63 + y_shift)
    pts[5] = _Pt(0.44 + x_shift, 0.62 + y_shift)
    pts[9] = _Pt(0.50 + x_shift, 0.60 + y_shift)
    pts[13] = _Pt(0.56 + x_shift, 0.62 + y_shift)
    pts[17] = _Pt(0.62 + x_shift, 0.65 + y_shift)

    for mcp, pip, dip, tip, open_flag in (
        (5, 6, 7, 8, index_open),
        (9, 10, 11, 12, middle_open),
        (13, 14, 15, 16, ring_open),
        (17, 18, 19, 20, pinky_open),
    ):
        base = pts[mcp]
        if open_flag:
            pts[pip] = _Pt(base.x, base.y - 0.10)
            pts[dip] = _Pt(base.x, base.y - 0.17)
            pts[tip] = _Pt(base.x, base.y - 0.24)
        else:
            pts[pip] = _Pt(base.x, base.y - 0.05)
            pts[dip] = _Pt(base.x, base.y + 0.01)
            pts[tip] = _Pt(base.x, base.y + 0.04)

    if pinch:
        pts[6] = _Pt(0.42, 0.54)
        pts[7] = _Pt(0.40, 0.50)
        pts[8] = _Pt(0.39, 0.48)
        pts[4] = _Pt(0.40, 0.49)
    elif thumb_open:
        pts[4] = _Pt(0.28, 0.58)
    else:
        pts[4] = _Pt(0.48, 0.64)
    return pts


def run_self_test(args: argparse.Namespace) -> int:
    """Runs a non-destructive gesture state-machine & runtime check and emits one JSON line."""
    model_path = Path(args.model)
    model_ready = model_path.is_file() and model_path.stat().st_size > 0
    camera_available: bool | None = None
    if not args.skip_camera_check:
        cap = open_camera(args.camera)
        camera_available = cap is not None
        if cap is not None:
            cap.release()

    checks: list[dict[str, object]] = []

    # 1. Index Pointer
    m = GestureStateMachine()
    ev = m.update(_sim_hand(index_open=True), 1.0)
    checks.append(
        {"name": "Index Pointer", "action": "move_cursor", "passed": any(e.action == "move_cursor" for e in ev)}
    )

    # 2. Quick Pinch -> Left Click
    m = GestureStateMachine()
    m.update(_sim_hand(pinch=True), 1.0)
    ev = m.update(_sim_hand(index_open=True), 1.2)
    checks.append({"name": "Quick Pinch", "action": "click", "passed": any(e.action == "click" for e in ev)})

    # 3. Hold Pinch -> Close Window
    m = GestureStateMachine()
    m.update(_sim_hand(pinch=True), 1.0)
    ev = m.update(_sim_hand(pinch=True), 1.95)
    checks.append(
        {"name": "Hold Pinch", "action": "close_window", "passed": any(e.action == "close_window" for e in ev)}
    )

    # 4. Two-Finger Scroll
    m = GestureStateMachine()
    m.update(_sim_hand(index_open=True, middle_open=True, y_shift=0.0), 1.0)
    ev = m.update(_sim_hand(index_open=True, middle_open=True, y_shift=-0.06), 1.1)
    checks.append({"name": "Two-Finger Scroll", "action": "scroll", "passed": any(e.action == "scroll" for e in ev)})

    # 5. Three-Finger Right Click
    m = GestureStateMachine()
    m.update(_sim_hand(index_open=True, middle_open=True, ring_open=True), 1.0)
    ev = m.update(_sim_hand(index_open=True, middle_open=True, ring_open=True), 1.5)
    checks.append(
        {"name": "Three-Finger Right Click", "action": "right_click", "passed": any(e.action == "right_click" for e in ev)}
    )

    # 6. Four-Finger Volume & Switch App
    m = GestureStateMachine()
    m.update(_sim_hand(index_open=True, middle_open=True, ring_open=True, pinky_open=True), 1.0)
    ev_v = m.update(
        _sim_hand(index_open=True, middle_open=True, ring_open=True, pinky_open=True, y_shift=-0.06), 1.3
    )
    ev_s = m.update(
        _sim_hand(index_open=True, middle_open=True, ring_open=True, pinky_open=True, x_shift=-0.18, y_shift=-0.06), 1.6
    )
    checks.append(
        {
            "name": "Four-Finger Volume & Switch",
            "action": "volume_up / switch_window_next",
            "passed": any(e.action == "volume_up" for e in ev_v) and any(e.action == "switch_window_next" for e in ev_s),
        }
    )

    # 7. Shaka -> Show Desktop
    m = GestureStateMachine()
    m.update(_sim_hand(thumb_open=True, pinky_open=True), 1.0)
    ev = m.update(_sim_hand(thumb_open=True, pinky_open=True), 1.55)
    checks.append(
        {"name": "Thumb + Pinky (Shaka)", "action": "toggle_desktop", "passed": any(e.action == "toggle_desktop" for e in ev)}
    )

    # 8. Open Palm -> Open J.A.R.V.I.S. Window
    m = GestureStateMachine()
    m.update(_sim_hand(thumb_open=True, index_open=True, middle_open=True, ring_open=True, pinky_open=True), 1.0)
    ev = m.update(_sim_hand(thumb_open=True, index_open=True, middle_open=True, ring_open=True, pinky_open=True), 1.65)
    checks.append(
        {"name": "Open Palm", "action": "open_jarvis", "passed": any(e.action == "open_jarvis" for e in ev)}
    )

    # 9. Closed Fist -> Media Play / Pause
    m = GestureStateMachine()
    m.update(_sim_hand(), 1.0)
    ev = m.update(_sim_hand(), 1.55)
    checks.append(
        {"name": "Closed Fist", "action": "media_play_pause", "passed": any(e.action == "media_play_pause" for e in ev)}
    )

    # 10. Index + Pinky -> Select & Move (Drag)
    m = GestureStateMachine()
    ev_start = m.update(_sim_hand(index_open=True, pinky_open=True), 1.0)
    ev_move = m.update(_sim_hand(index_open=True, pinky_open=True, x_shift=0.10), 1.1)
    m.update(_sim_hand(index_open=True), 1.2)
    ev_end = m.update(_sim_hand(index_open=True), 1.3)
    checks.append(
        {
            "name": "Index + Pinky (Drag & Move)",
            "action": "drag_start / drag_move / drag_end",
            "passed": (
                any(e.action == "drag_start" for e in ev_start)
                and any(e.action == "drag_move" for e in ev_move)
                and any(e.action == "drag_end" for e in ev_end)
            ),
        }
    )

    all_passed = all(bool(c["passed"]) for c in checks)
    payload = {
        "ok": bool(model_ready and all_passed),
        "python": sys.version.split()[0],
        "modelReady": model_ready,
        "cameraAvailable": camera_available,
        "results": checks,
    }
    sys.stdout.write(json.dumps(payload) + "\n")
    sys.stdout.flush()
    return 0


if __name__ == "__main__":
    parsed = parse_args()
    if parsed.self_test:
        raise SystemExit(run_self_test(parsed))
    raise SystemExit(run_service(parsed))
