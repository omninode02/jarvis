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
RIGHT_CLICK_HOLD_S = 0.40
RIGHT_CLICK_COOLDOWN_S = 1.10
SHAKA_HOLD_S = 0.45
SHAKA_COOLDOWN_S = 2.00
VOLUME_STEP_COOLDOWN_S = 0.25
SWITCH_SWIPE_THRESHOLD = 0.14
SWITCH_COOLDOWN_S = 1.20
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
    right_click_hold_s: float = RIGHT_CLICK_HOLD_S
    right_click_cooldown_s: float = RIGHT_CLICK_COOLDOWN_S
    shaka_hold_s: float = SHAKA_HOLD_S
    shaka_cooldown_s: float = SHAKA_COOLDOWN_S
    volume_step_cooldown_s: float = VOLUME_STEP_COOLDOWN_S
    switch_swipe_threshold: float = SWITCH_SWIPE_THRESHOLD
    switch_cooldown_s: float = SWITCH_COOLDOWN_S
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

    if index_open and middle_open and ring_open and pinky_open and not thumb_open:
        return ("four", pinch_ratio)

    if index_open and pinky_open and not middle_open and not ring_open:
        return ("drag", pinch_ratio)

    if index_open and middle_open and ring_open and not pinky_open:
        return ("three", pinch_ratio)

    if thumb_open and pinky_open and not index_open and not middle_open and not ring_open:
        return ("shaka", pinch_ratio)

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

        self._three_start: float | None = None
        self._three_fired = False
        self._three_cooldown_until = 0.0

        self._shaka_start: float | None = None
        self._shaka_fired = False
        self._shaka_cooldown_until = 0.0

        self._four_anchor_x: float | None = None
        self._four_prev_y: float | None = None
        self._volume_cooldown_until = 0.0
        self._switch_cooldown_until = 0.0
        self._dragging = False
        self._drag_lost_at: float | None = None

        self._palm_lost_at: float | None = None
        self._fist_lost_at: float | None = None
        self._three_lost_at: float | None = None
        self._shaka_lost_at: float | None = None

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
        self._palm_lost_at = None
        self._fist_start = None
        self._fist_fired = False
        self._fist_lost_at = None
        self._three_start = None
        self._three_fired = False
        self._three_lost_at = None
        self._shaka_start = None
        self._shaka_fired = False
        self._shaka_lost_at = None
        self._drag_lost_at = None
        self._four_anchor_x = None
        self._four_prev_y = None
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
        if self._cursor_x is None or self._cursor_y is None:
            self._cursor_x, self._cursor_y = norm_x, norm_y
        else:
            dx = norm_x - self._cursor_x
            dy = norm_y - self._cursor_y
            dist = math.hypot(dx, dy)
            # Deadzone suppresses micro-jitter when holding steady; adaptive alpha
            # keeps fine targeting smooth while fast sweeps remain responsive.
            if dist >= 0.0025:
                alpha = min(0.65, max(0.18, self.config.cursor_smoothing * (0.6 + dist * 6.0)))
                self._cursor_x += alpha * dx
                self._cursor_y += alpha * dy
        return (self._cursor_x, self._cursor_y)

    def update(self, landmarks: Sequence[LandmarkLike] | None, now: float) -> list[GestureEvent]:
        """Processes one frame of landmarks and returns ordered gesture events."""
        if not landmarks or len(landmarks) < 21:
            was_dragging = self._dragging
            self._dragging = False
            self.reset_hand()
            if was_dragging:
                return [GestureEvent(action="drag_end", label="Drag Released", speech="Released")]
            return []

        posture, _ = classify_posture(landmarks, self._pinching, self.config)
        events: list[GestureEvent] = []
        glitch_grace_s = 0.08

        if posture == "drag":
            self._drag_lost_at = None
        elif self._dragging:
            if self._drag_lost_at is None:
                self._drag_lost_at = now
            elif (now - self._drag_lost_at) >= glitch_grace_s:
                self._dragging = False
                self._drag_lost_at = None
                events.append(GestureEvent(action="drag_end", label="Drag Released", speech="Released"))

        if posture == "palm":
            self._palm_lost_at = None
        elif self._palm_start is not None:
            if self._palm_lost_at is None:
                self._palm_lost_at = now
            elif (now - self._palm_lost_at) >= glitch_grace_s:
                self._palm_start = None
                self._palm_fired = False
                self._palm_lost_at = None

        if posture == "fist":
            self._fist_lost_at = None
        elif self._fist_start is not None:
            if self._fist_lost_at is None:
                self._fist_lost_at = now
            elif (now - self._fist_lost_at) >= glitch_grace_s:
                self._fist_start = None
                self._fist_fired = False
                self._fist_lost_at = None

        if posture == "three":
            self._three_lost_at = None
        elif self._three_start is not None:
            if self._three_lost_at is None:
                self._three_lost_at = now
            elif (now - self._three_lost_at) >= glitch_grace_s:
                self._three_start = None
                self._three_fired = False
                self._three_lost_at = None

        if posture == "shaka":
            self._shaka_lost_at = None
        elif self._shaka_start is not None:
            if self._shaka_lost_at is None:
                self._shaka_lost_at = now
            elif (now - self._shaka_lost_at) >= glitch_grace_s:
                self._shaka_start = None
                self._shaka_fired = False
                self._shaka_lost_at = None

        if posture != "four":
            self._four_anchor_x = None
            self._four_prev_y = None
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

        if posture == "drag":
            cx, cy = self._map_cursor(landmarks[INDEX_TIP].x, landmarks[INDEX_TIP].y)
            if not self._dragging:
                self._dragging = True
                speech = "Grabbing, move to drag" if self._should_speak_posture("drag", now) else None
                events.append(
                    GestureEvent(
                        action="drag_start",
                        label="Index + Pinky · Grab & Move",
                        speech=speech,
                        x=cx,
                        y=cy,
                    )
                )
            else:
                events.append(
                    GestureEvent(
                        action="drag_move",
                        label="Dragging",
                        x=cx,
                        y=cy,
                    )
                )
        elif posture == "pointer":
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
                        action="open_jarvis",
                        label="Open Palm · Open J.A.R.V.I.S.",
                        speech="Opening Jarvis",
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
        elif posture == "three":
            if self._three_start is None:
                self._three_start = now
                self._three_fired = False
            elif (
                not self._three_fired
                and (now - self._three_start) >= self.config.right_click_hold_s
                and now >= self._three_cooldown_until
            ):
                self._three_fired = True
                self._three_cooldown_until = now + self.config.right_click_cooldown_s
                events.append(
                    GestureEvent(
                        action="right_click",
                        label="Three Fingers · Right Click",
                        speech="Right click",
                    )
                )
        elif posture == "shaka":
            if self._shaka_start is None:
                self._shaka_start = now
                self._shaka_fired = False
            elif (
                not self._shaka_fired
                and (now - self._shaka_start) >= self.config.shaka_hold_s
                and now >= self._shaka_cooldown_until
            ):
                self._shaka_fired = True
                self._shaka_cooldown_until = now + self.config.shaka_cooldown_s
                events.append(
                    GestureEvent(
                        action="toggle_desktop",
                        label="Thumb + Pinky · Show Desktop",
                        speech="Toggling desktop",
                    )
                )
        elif posture == "four":
            mirrored_x = 1.0 - landmarks[MIDDLE_MCP].x
            mid_y = landmarks[MIDDLE_MCP].y
            if self._four_anchor_x is None:
                self._four_anchor_x = mirrored_x
            if self._four_prev_y is None:
                self._four_prev_y = mid_y

            dx = mirrored_x - self._four_anchor_x
            dy = self._four_prev_y - mid_y
            self._four_prev_y = mid_y

            if abs(dx) >= self.config.switch_swipe_threshold and now >= self._switch_cooldown_until:
                self._switch_cooldown_until = now + self.config.switch_cooldown_s
                self._four_anchor_x = mirrored_x
                forward = dx > 0
                events.append(
                    GestureEvent(
                        action="switch_window_next" if forward else "switch_window_prev",
                        label="Four-Finger Swipe · Switch App",
                        speech="Next window" if forward else "Previous window",
                    )
                )
            elif abs(dy) >= 0.035 and now >= self._volume_cooldown_until:
                self._volume_cooldown_until = now + self.config.volume_step_cooldown_s
                up = dy > 0
                events.append(
                    GestureEvent(
                        action="volume_up" if up else "volume_down",
                        label="Four Fingers · Volume Up" if up else "Four Fingers · Volume Down",
                        speech="Volume up" if up and self._should_speak_posture("volume", now) else (
                            "Volume down" if not up and self._should_speak_posture("volume", now) else None
                        ),
                    )
                )

        self._last_posture = posture
        return events
