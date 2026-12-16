"""Pure MediaPipe hand-landmark gesture classifier and temporal state machine."""

from __future__ import annotations

from dataclasses import dataclass
import math
from typing import Protocol, Sequence


class LandmarkLike(Protocol):
    """Minimal normalized 2D/3D hand landmark interface."""

    x: float
    y: float


# MediaPipe 21-point hand landmark indices.
WRIST = 0
THUMB_CMC = 1
THUMB_MCP = 2
THUMB_IP = 3
THUMB_TIP = 4
INDEX_MCP = 5
INDEX_PIP = 6
INDEX_DIP = 7
INDEX_TIP = 8
MIDDLE_MCP = 9
MIDDLE_PIP = 10
MIDDLE_DIP = 11
MIDDLE_TIP = 12
RING_MCP = 13
RING_PIP = 14
RING_DIP = 15
RING_TIP = 16
PINKY_MCP = 17
PINKY_PIP = 18
PINKY_DIP = 19
PINKY_TIP = 20

PINCH_CLOSE_RATIO = 0.34
PINCH_RELEASE_RATIO = 0.48
CLICK_MAX_HOLD_S = 0.55
CLOSE_HOLD_S = 0.85
CLOSE_COOLDOWN_S = 2.50
PALM_HOLD_S = 0.55
PALM_COOLDOWN_S = 2.50
FIST_HOLD_S = 0.45
FIST_COOLDOWN_S = 1.60
POSTURE_SPEECH_COOLDOWN_S = 3.50


@dataclass(frozen=True)
class GestureEvent:
    """Actionable gesture output emitted by the detector state machine."""

    action: str
    label: str
    speech: str | None = None
    x: float | None = None
    y: float | None = None
    delta_y: float | None = None


@dataclass(frozen=True)
class GestureConfig:
    """Tunable thresholds for scale-invariant gesture recognition."""

    pinch_close_ratio: float = PINCH_CLOSE_RATIO
    pinch_release_ratio: float = PINCH_RELEASE_RATIO
    click_max_hold_s: float = CLICK_MAX_HOLD_S
    close_hold_s: float = CLOSE_HOLD_S
    close_cooldown_s: float = CLOSE_COOLDOWN_S
    palm_hold_s: float = PALM_HOLD_S
    palm_cooldown_s: float = PALM_COOLDOWN_S
    fist_hold_s: float = FIST_HOLD_S
    fist_cooldown_s: float = FIST_COOLDOWN_S
    posture_speech_cooldown_s: float = POSTURE_SPEECH_COOLDOWN_S
    cursor_smoothing: float = 0.35
    active_margin: float = 0.14


def distance_2d(a: LandmarkLike, b: LandmarkLike) -> float:
    """Returns Euclidean distance between two normalized landmarks."""
    return math.hypot(a.x - b.x, a.y - b.y)


def is_finger_extended(
    landmarks: Sequence[LandmarkLike],
    tip_idx: int,
    pip_idx: int,
    mcp_idx: int,
) -> bool:
    """Checks whether a finger is extended using rotation-invariant wrist ratios."""
    wrist = landmarks[WRIST]
    tip_dist = distance_2d(wrist, landmarks[tip_idx])
    pip_dist = distance_2d(wrist, landmarks[pip_idx])
    mcp_dist = distance_2d(wrist, landmarks[mcp_idx])
    return tip_dist > pip_dist * 1.08 and tip_dist > mcp_dist * 1.15


def is_thumb_extended(landmarks: Sequence[LandmarkLike], palm_size: float) -> bool:
    """Checks whether the thumb is extended away from the palm."""
    thumb_tip = landmarks[THUMB_TIP]
    across_palm = distance_2d(thumb_tip, landmarks[PINKY_MCP])
    from_index_base = distance_2d(thumb_tip, landmarks[INDEX_MCP])
    return across_palm > palm_size * 0.95 and from_index_base > palm_size * 0.55


def classify_posture(
    landmarks: Sequence[LandmarkLike],
    currently_pinching: bool = False,
    config: GestureConfig | None = None,
) -> tuple[str, float]:
    """Classifies the current frame's static hand posture and returns (posture, pinch_ratio)."""
    if len(landmarks) < 21:
        return ("none", 1.0)

    cfg = config or GestureConfig()
    palm_size = max(distance_2d(landmarks[WRIST], landmarks[MIDDLE_MCP]), 1e-4)
    pinch_ratio = distance_2d(landmarks[THUMB_TIP], landmarks[INDEX_TIP]) / palm_size

    thumb_open = is_thumb_extended(landmarks, palm_size)
    index_open = is_finger_extended(landmarks, INDEX_TIP, INDEX_PIP, INDEX_MCP)
    middle_open = is_finger_extended(landmarks, MIDDLE_TIP, MIDDLE_PIP, MIDDLE_MCP)
    ring_open = is_finger_extended(landmarks, RING_TIP, RING_PIP, RING_MCP)
    pinky_open = is_finger_extended(landmarks, PINKY_TIP, PINKY_PIP, PINKY_MCP)

    # A closed fist curls all four fingers tightly into the palm; pinch keeps
    # middle/ring/pinky out of the way or index tip touching thumb outside palm curl.
    all_four_curled = not index_open and not middle_open and not ring_open and not pinky_open
    pinch_threshold = cfg.pinch_release_ratio if currently_pinching else cfg.pinch_close_ratio
    index_reach = distance_2d(landmarks[WRIST], landmarks[INDEX_TIP]) / palm_size

    if pinch_ratio <= pinch_threshold and (not all_four_curled or index_reach > 1.08 or currently_pinching):
        return ("pinch", pinch_ratio)

    if index_open and middle_open and ring_open and pinky_open and thumb_open:
        return ("palm", pinch_ratio)

    if all_four_curled and not thumb_open:
        return ("fist", pinch_ratio)

    if index_open and middle_open and not ring_open and not pinky_open:
        return ("scroll", pinch_ratio)

    if index_open and not middle_open and not ring_open and not pinky_open:
        return ("pointer", pinch_ratio)

    return ("neutral", pinch_ratio)


def _clamp01(value: float) -> float:
    return max(0.0, min(1.0, value))


class GestureStateMachine:
    """Turns per-frame hand landmarks into debounced OS/app actions and TTS labels."""

    def __init__(self, config: GestureConfig | None = None) -> None:
        self.config = config or GestureConfig()
        self._pinching = False
        self._pinch_start = 0.0
        self._close_fired_in_pinch = False
        self._close_cooldown_until = 0.0

        self._palm_start: float | None = None
        self._palm_fired = False
        self._palm_cooldown_until = 0.0

        self._fist_start: float | None = None
        self._fist_fired = False
        self._fist_cooldown_until = 0.0

        self._cursor_x: float | None = None
        self._cursor_y: float | None = None
        self._prev_scroll_y: float | None = None
        self._last_posture: str = "none"
        self._last_spoken_at: dict[str, float] = {}

    def reset_hand(self) -> None:
        """Clears transient posture timers when no hand is visible."""
        self._pinching = False
        self._close_fired_in_pinch = False
        self._palm_start = None
        self._palm_fired = False
        self._fist_start = None
        self._fist_fired = False
        self._prev_scroll_y = None
        self._last_posture = "none"

    def _should_speak_posture(self, posture: str, now: float) -> bool:
        last = self._last_spoken_at.get(posture, -1e9)
        if now - last < self.config.posture_speech_cooldown_s:
            return False
        self._last_spoken_at[posture] = now
        return True

    def _map_cursor(self, raw_x: float, raw_y: float) -> tuple[float, float]:
        # Mirror horizontal camera coordinate so moving right moves cursor right.
        mirrored_x = 1.0 - raw_x
        margin = self.config.active_margin
        span = max(1.0 - 2.0 * margin, 0.1)
        norm_x = _clamp01((mirrored_x - margin) / span)
        norm_y = _clamp01((raw_y - margin) / span)
        alpha = self.config.cursor_smoothing
        if self._cursor_x is None or self._cursor_y is None:
            self._cursor_x, self._cursor_y = norm_x, norm_y
        else:
            self._cursor_x += alpha * (norm_x - self._cursor_x)
            self._cursor_y += alpha * (norm_y - self._cursor_y)
        return (self._cursor_x, self._cursor_y)

    def update(self, landmarks: Sequence[LandmarkLike] | None, now: float) -> list[GestureEvent]:
        """Processes one frame of landmarks and returns ordered gesture events."""
        if not landmarks or len(landmarks) < 21:
            self.reset_hand()
            return []

        posture, _ = classify_posture(landmarks, self._pinching, self.config)
        events: list[GestureEvent] = []

        if posture != "palm":
            self._palm_start = None
            self._palm_fired = False
        if posture != "fist":
            self._fist_start = None
            self._fist_fired = False
        if posture != "scroll":
            self._prev_scroll_y = None

        # Handle pinch transitions first so releasing pinch emits click cleanly.
        if posture == "pinch":
            if not self._pinching:
                self._pinching = True
                self._pinch_start = now
                self._close_fired_in_pinch = False
            held = now - self._pinch_start
            if (
                held >= self.config.close_hold_s
                and not self._close_fired_in_pinch
                and now >= self._close_cooldown_until
            ):
                self._close_fired_in_pinch = True
                self._close_cooldown_until = now + self.config.close_cooldown_s
                events.append(
                    GestureEvent(
                        action="close_window",
                        label="Pinch Hold · Close Window",
                        speech="Pinch held, closing window",
                    )
                )
            self._last_posture = "pinch"
            return events

        if self._pinching:
            held = now - self._pinch_start
            was_closed = self._close_fired_in_pinch
            self._pinching = False
            self._close_fired_in_pinch = False
            if not was_closed and 0.03 <= held <= self.config.click_max_hold_s:
                events.append(
                    GestureEvent(
                        action="click",
                        label="Quick Pinch · Click",
                        speech="Click",
                    )
                )

        if posture == "pointer":
            cx, cy = self._map_cursor(landmarks[INDEX_TIP].x, landmarks[INDEX_TIP].y)
            speech = (
                "Pointing, cursor active"
                if self._last_posture != "pointer" and self._should_speak_posture("pointer", now)
                else None
            )
            events.append(
                GestureEvent(
                    action="move_cursor",
                    label="Index Pointer",
                    speech=speech,
                    x=cx,
                    y=cy,
                )
            )
        elif posture == "scroll":
            mid_y = (landmarks[INDEX_TIP].y + landmarks[MIDDLE_TIP].y) * 0.5
            delta_y = 0.0 if self._prev_scroll_y is None else (self._prev_scroll_y - mid_y)
            self._prev_scroll_y = mid_y
            speech = (
                "Two fingers, scrolling"
                if self._last_posture != "scroll" and self._should_speak_posture("scroll", now)
                else None
            )
            if abs(delta_y) > 0.004 or speech is not None:
                events.append(
                    GestureEvent(
                        action="scroll",
                        label="Two-Finger Scroll",
                        speech=speech,
                        delta_y=delta_y,
                    )
                )
        elif posture == "palm":
            if self._palm_start is None:
                self._palm_start = now
                self._palm_fired = False
            elif (
                not self._palm_fired
                and (now - self._palm_start) >= self.config.palm_hold_s
                and now >= self._palm_cooldown_until
            ):
                self._palm_fired = True
                self._palm_cooldown_until = now + self.config.palm_cooldown_s
                events.append(
                    GestureEvent(
                        action="wake_jarvis",
                        label="Open Palm · Wake Jarvis",
                        speech="Open palm, activating Jarvis",
                    )
                )
        elif posture == "fist":
            if self._fist_start is None:
                self._fist_start = now
                self._fist_fired = False
            elif (
                not self._fist_fired
                and (now - self._fist_start) >= self.config.fist_hold_s
                and now >= self._fist_cooldown_until
            ):
                self._fist_fired = True
                self._fist_cooldown_until = now + self.config.fist_cooldown_s
                events.append(
                    GestureEvent(
                        action="media_play_pause",
                        label="Closed Fist · Play / Pause",
                        speech="Closed fist, play pause",
                    )
                )

        self._last_posture = posture
        return events
