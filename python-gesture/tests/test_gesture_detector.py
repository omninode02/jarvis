"""Unit tests for MediaPipe hand-gesture posture classification and pinch-hold safety."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from gesture_detector import GestureConfig, GestureStateMachine, classify_posture


@dataclass
class Point:
    x: float
    y: float


def make_hand(
    *,
    thumb_open: bool = False,
    index_open: bool = False,
    middle_open: bool = False,
    ring_open: bool = False,
    pinky_open: bool = False,
    pinch: bool = False,
    index_tip_xy: tuple[float, float] | None = None,
    middle_tip_xy: tuple[float, float] | None = None,
) -> list[Point]:
    """Constructs a synthetic 21-point hand matching MediaPipe landmark proportions."""
    pts = [Point(0.5, 0.8)] * 21
    # Wrist and knuckles (palm_size ~ 0.20)
    pts[0] = Point(0.50, 0.80)
    pts[1] = Point(0.43, 0.74)
    pts[2] = Point(0.39, 0.68)
    pts[3] = Point(0.36, 0.63)
    pts[5] = Point(0.44, 0.62)
    pts[9] = Point(0.50, 0.60)
    pts[13] = Point(0.56, 0.62)
    pts[17] = Point(0.62, 0.65)

    def set_finger(mcp: int, pip: int, dip: int, tip: int, extended: bool) -> None:
        base = pts[mcp]
        if extended:
            pts[pip] = Point(base.x, base.y - 0.10)
            pts[dip] = Point(base.x, base.y - 0.17)
            pts[tip] = Point(base.x, base.y - 0.24)
        else:
            pts[pip] = Point(base.x, base.y - 0.05)
            pts[dip] = Point(base.x, base.y + 0.01)
            pts[tip] = Point(base.x, base.y + 0.04)

    set_finger(5, 6, 7, 8, index_open)
    set_finger(9, 10, 11, 12, middle_open)
    set_finger(13, 14, 15, 16, ring_open)
    set_finger(17, 18, 19, 20, pinky_open)

    if pinch:
        pts[6] = Point(0.42, 0.54)
        pts[7] = Point(0.40, 0.50)
        pts[8] = Point(0.39, 0.48)
        pts[4] = Point(0.40, 0.49)
    elif thumb_open:
        pts[4] = Point(0.28, 0.58)
    else:
        pts[4] = Point(0.48, 0.64)

    if index_tip_xy is not None:
        pts[8] = Point(*index_tip_xy)
    if middle_tip_xy is not None:
        pts[12] = Point(*middle_tip_xy)
    return pts


class GestureDetectorTests(unittest.TestCase):
    def test_pointer_moves_cursor_and_speaks_once(self) -> None:
        machine = GestureStateMachine()
        hand = make_hand(index_open=True, index_tip_xy=(0.50, 0.36))
        ev1 = machine.update(hand, 1.0)
        self.assertEqual(len(ev1), 1)
        self.assertEqual(ev1[0].action, "move_cursor")
        self.assertIsNotNone(ev1[0].speech)

        ev2 = machine.update(make_hand(index_open=True, index_tip_xy=(0.45, 0.34)), 1.05)
        self.assertEqual(ev2[0].action, "move_cursor")
        self.assertIsNone(ev2[0].speech)

    def test_quick_pinch_emits_click_without_closing_window(self) -> None:
        machine = GestureStateMachine(GestureConfig(click_max_hold_s=0.5, close_hold_s=0.85))
        self.assertEqual(machine.update(make_hand(pinch=True), 1.0), [])
        self.assertEqual(machine.update(make_hand(pinch=True), 1.25), [])
        released = machine.update(make_hand(index_open=True), 1.30)
        self.assertEqual([e.action for e in released], ["click", "move_cursor"])

    def test_hold_pinch_emits_close_window_once_with_cooldown(self) -> None:
        machine = GestureStateMachine(
            GestureConfig(click_max_hold_s=0.5, close_hold_s=0.8, close_cooldown_s=2.5)
        )
        self.assertEqual(machine.update(make_hand(pinch=True), 1.0), [])
        self.assertEqual(machine.update(make_hand(pinch=True), 1.5), [])
        close_ev = machine.update(make_hand(pinch=True), 1.85)
        self.assertEqual([e.action for e in close_ev], ["close_window"])
        self.assertIn("closing window", (close_ev[0].speech or "").lower())

        # Holding continuously does not re-fire close, and releasing does not click.
        self.assertEqual(machine.update(make_hand(pinch=True), 2.1), [])
        released = machine.update(make_hand(index_open=True), 2.2)
        self.assertEqual([e.action for e in released], ["move_cursor"])

    def test_two_finger_scroll_tracks_vertical_delta(self) -> None:
        machine = GestureStateMachine()
        ev1 = machine.update(
            make_hand(index_open=True, middle_open=True, index_tip_xy=(0.44, 0.36), middle_tip_xy=(0.50, 0.34)),
            1.0,
        )
        self.assertEqual(ev1[0].action, "scroll")
        ev2 = machine.update(
            make_hand(index_open=True, middle_open=True, index_tip_xy=(0.44, 0.28), middle_tip_xy=(0.50, 0.26)),
            1.05,
        )
        self.assertEqual(ev2[0].action, "scroll")
        self.assertGreater(ev2[0].delta_y or 0.0, 0.05)

    def test_open_palm_opens_jarvis_window(self) -> None:
        machine = GestureStateMachine(GestureConfig(palm_hold_s=0.5))
        palm = make_hand(thumb_open=True, index_open=True, middle_open=True, ring_open=True, pinky_open=True)
        self.assertEqual(machine.update(palm, 1.0), [])
        fired = machine.update(palm, 1.55)
        self.assertEqual([e.action for e in fired], ["open_jarvis"])

    def test_closed_fist_toggles_media_play_pause(self) -> None:
        machine = GestureStateMachine(GestureConfig(fist_hold_s=0.4))
        fist = make_hand()
        posture, _ = classify_posture(fist)
        self.assertEqual(posture, "fist")
        self.assertEqual(machine.update(fist, 1.0), [])
        fired = machine.update(fist, 1.45)
        self.assertEqual([e.action for e in fired], ["media_play_pause"])

    def test_three_fingers_triggers_right_click(self) -> None:
        machine = GestureStateMachine(GestureConfig(right_click_hold_s=0.35))
        three = make_hand(index_open=True, middle_open=True, ring_open=True)
        posture, _ = classify_posture(three)
        self.assertEqual(posture, "three")
        self.assertEqual(machine.update(three, 1.0), [])
        fired = machine.update(three, 1.40)
        self.assertEqual([e.action for e in fired], ["right_click"])

    def test_shaka_toggles_desktop(self) -> None:
        machine = GestureStateMachine(GestureConfig(shaka_hold_s=0.4))
        shaka = make_hand(thumb_open=True, pinky_open=True)
        posture, _ = classify_posture(shaka)
        self.assertEqual(posture, "shaka")
        self.assertEqual(machine.update(shaka, 1.0), [])
        fired = machine.update(shaka, 1.45)
        self.assertEqual([e.action for e in fired], ["toggle_desktop"])

    def test_four_fingers_controls_volume_and_window_switch(self) -> None:
        machine = GestureStateMachine(GestureConfig(switch_swipe_threshold=0.14))
        four = make_hand(index_open=True, middle_open=True, ring_open=True, pinky_open=True)
        posture, _ = classify_posture(four)
        self.assertEqual(posture, "four")
        self.assertEqual(machine.update(four, 1.0), [])

        # Move hand upward -> volume_up
        four_up = make_hand(index_open=True, middle_open=True, ring_open=True, pinky_open=True)
        four_up[9] = Point(0.50, 0.54)
        ev_vol = machine.update(four_up, 1.3)
        self.assertEqual([e.action for e in ev_vol], ["volume_up"])

        # Swipe right (lower raw X because camera is mirrored) -> switch_window_next
        four_swipe = make_hand(index_open=True, middle_open=True, ring_open=True, pinky_open=True)
        four_swipe[9] = Point(0.32, 0.54)
        ev_sw = machine.update(four_swipe, 1.6)
        self.assertEqual([e.action for e in ev_sw], ["switch_window_next"])

    def test_drag_selects_moves_and_releases(self) -> None:
        machine = GestureStateMachine()
        drag_hand = make_hand(index_open=True, pinky_open=True)
        posture, _ = classify_posture(drag_hand)
        self.assertEqual(posture, "drag")

        ev1 = machine.update(drag_hand, 1.0)
        self.assertEqual([e.action for e in ev1], ["drag_start"])

        ev2 = machine.update(make_hand(index_open=True, pinky_open=True, index_tip_xy=(0.40, 0.35)), 1.05)
        self.assertEqual([e.action for e in ev2], ["drag_move"])

        ev3 = machine.update(make_hand(index_open=True), 1.15)
        self.assertEqual([e.action for e in ev3], ["drag_end", "move_cursor"])


if __name__ == "__main__":
    unittest.main()
