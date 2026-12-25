"""Windows OS automation primitives (cursor, click, scroll, media, window close)."""

from __future__ import annotations

import ctypes
from ctypes import wintypes

user32 = ctypes.windll.user32

SM_CXSCREEN = 0
SM_CYSCREEN = 1
MOUSEEVENTF_LEFTDOWN = 0x0002
MOUSEEVENTF_LEFTUP = 0x0004
MOUSEEVENTF_RIGHTDOWN = 0x0008
MOUSEEVENTF_RIGHTUP = 0x0010
MOUSEEVENTF_WHEEL = 0x0800
KEYEVENTF_KEYUP = 0x0002
VK_SHIFT = 0x10
VK_MENU = 0x12
VK_TAB = 0x09
VK_LWIN = 0x5B
VK_D = 0x44
VK_VOLUME_DOWN = 0xAE
VK_VOLUME_UP = 0xAF
VK_MEDIA_PLAY_PAUSE = 0xB3
WM_CLOSE = 0x0010

# Never send WM_CLOSE to Windows shell desktop/taskbar surfaces, which would prompt Windows shutdown.
PROTECTED_WINDOW_CLASSES = frozenset(
    {
        "Shell_TrayWnd",
        "Shell_SecondaryTrayWnd",
        "Progman",
        "WorkerW",
        "Windows.UI.Core.CoreWindow",
    }
)


def move_cursor_norm(x_norm: float, y_norm: float) -> tuple[int, int]:
    """Moves the Windows mouse cursor to normalized screen coordinates [0..1]."""
    width = max(user32.GetSystemMetrics(SM_CXSCREEN), 1)
    height = max(user32.GetSystemMetrics(SM_CYSCREEN), 1)
    px = max(0, min(width - 1, int(round(x_norm * (width - 1)))))
    py = max(0, min(height - 1, int(round(y_norm * (height - 1)))))
    user32.SetCursorPos(px, py)
    return (px, py)


def left_click() -> None:
    """Triggers a left mouse click at the current cursor position."""
    user32.mouse_event(MOUSEEVENTF_LEFTDOWN, 0, 0, 0, 0)
    user32.mouse_event(MOUSEEVENTF_LEFTUP, 0, 0, 0, 0)


def mouse_down() -> None:
    """Presses and holds the left mouse button to start dragging an app or folder."""
    user32.mouse_event(MOUSEEVENTF_LEFTDOWN, 0, 0, 0, 0)


def mouse_up() -> None:
    """Releases the left mouse button to drop the dragged item."""
    user32.mouse_event(MOUSEEVENTF_LEFTUP, 0, 0, 0, 0)


def right_click() -> None:
    """Triggers a right mouse click at the current cursor position."""
    user32.mouse_event(MOUSEEVENTF_RIGHTDOWN, 0, 0, 0, 0)
    user32.mouse_event(MOUSEEVENTF_RIGHTUP, 0, 0, 0, 0)


def volume_step(up: bool) -> None:
    """Adjusts Windows master volume one step up or down."""
    vk = VK_VOLUME_UP if up else VK_VOLUME_DOWN
    user32.keybd_event(vk, 0, 0, 0)
    user32.keybd_event(vk, 0, KEYEVENTF_KEYUP, 0)


def switch_window(forward: bool = True) -> None:
    """Switches between open Windows apps using Alt+Tab or Alt+Shift+Tab."""
    user32.keybd_event(VK_MENU, 0, 0, 0)
    if not forward:
        user32.keybd_event(VK_SHIFT, 0, 0, 0)
    user32.keybd_event(VK_TAB, 0, 0, 0)
    user32.keybd_event(VK_TAB, 0, KEYEVENTF_KEYUP, 0)
    if not forward:
        user32.keybd_event(VK_SHIFT, 0, KEYEVENTF_KEYUP, 0)
    user32.keybd_event(VK_MENU, 0, KEYEVENTF_KEYUP, 0)


def toggle_desktop() -> None:
    """Minimizes or restores all open windows via Win+D."""
    user32.keybd_event(VK_LWIN, 0, 0, 0)
    user32.keybd_event(VK_D, 0, 0, 0)
    user32.keybd_event(VK_D, 0, KEYEVENTF_KEYUP, 0)
    user32.keybd_event(VK_LWIN, 0, KEYEVENTF_KEYUP, 0)


def scroll_vertical(delta_norm: float, sensitivity: float = 2800.0) -> int:
    """Scrolls the foreground control vertically using normalized hand Y movement."""
    wheel_delta = int(round(delta_norm * sensitivity))
    if wheel_delta == 0:
        return 0
    user32.mouse_event(MOUSEEVENTF_WHEEL, 0, 0, ctypes.c_uint32(wheel_delta).value, 0)
    return wheel_delta


def media_play_pause() -> None:
    """Sends the global Windows media Play/Pause virtual key."""
    user32.keybd_event(VK_MEDIA_PLAY_PAUSE, 0, 0, 0)
    user32.keybd_event(VK_MEDIA_PLAY_PAUSE, 0, KEYEVENTF_KEYUP, 0)


def _window_text(hwnd: int) -> str:
    length = user32.GetWindowTextLengthW(hwnd)
    if length <= 0:
        return ""
    buf = ctypes.create_unicode_buffer(length + 1)
    user32.GetWindowTextW(hwnd, buf, length + 1)
    return buf.value.strip()


def _window_class(hwnd: int) -> str:
    buf = ctypes.create_unicode_buffer(256)
    user32.GetClassNameW(hwnd, buf, 256)
    return buf.value.strip()


def close_active_window() -> tuple[bool, str]:
    """Posts WM_CLOSE to the currently focused non-shell Windows window."""
    hwnd = int(user32.GetForegroundWindow())
    if not hwnd:
        return (False, "No active window")

    class_name = _window_class(hwnd)
    title = _window_text(hwnd) or class_name or "Active Window"
    if class_name in PROTECTED_WINDOW_CLASSES:
        return (False, f"Protected shell surface ({class_name})")

    posted = bool(user32.PostMessageW(wintypes.HWND(hwnd), WM_CLOSE, 0, 0))
    return (posted, title)
