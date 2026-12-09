import { useCallback, useEffect, useRef } from "react";
import { X } from "lucide-react";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  side: "left" | "right";
  title: string;
  children: React.ReactNode;
};

/**
 * Native modal `<dialog>` slide-in drawer for mobile/tablet sidebars.
 * Uses CSS scroll-snap for swipe-to-dismiss and falls back cleanly where
 * scroll-initial-target or scroll-driven animations aren't supported.
 */
export function SideDrawer({ open, onOpenChange, side, title, children }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const closingRef = useRef(false);

  const openLeft = useCallback((scroller: HTMLDivElement) => {
    return side === "left" ? 0 : Math.max(0, scroller.scrollWidth - scroller.clientWidth);
  }, [side]);

  const closedLeft = useCallback((scroller: HTMLDivElement) => {
    return side === "left" ? Math.max(0, scroller.scrollWidth - scroller.clientWidth) : 0;
  }, [side]);

  const requestClose = useCallback(() => {
    const dialog = dialogRef.current;
    const scroller = scrollerRef.current;
    if (!dialog?.open || !scroller) {
      onOpenChange(false);
      return;
    }
    closingRef.current = true;
    scroller.scrollTo({ left: closedLeft(scroller), behavior: "auto" });
    // Safety fallback if the user has reduced motion or scroll is already at closed stop.
    if (Math.abs(scroller.scrollLeft - closedLeft(scroller)) < 2) {
      dialog.close();
      closingRef.current = false;
      onOpenChange(false);
    }
  }, [closedLeft, onOpenChange]);

  useEffect(() => {
    const dialog = dialogRef.current;
    const scroller = scrollerRef.current;
    const sheet = sheetRef.current;
    if (!dialog || !scroller || !sheet) return;

    const visibleThreshold = 1 / Math.max(window.innerWidth, 320);
    let hasBeenVisible = false;

    const observer = new IntersectionObserver(
      (entries) => {
        if (!dialog.open) return;
        const entry = entries.at(-1);
        if (!entry) return;
        if (entry.intersectionRatio >= visibleThreshold) {
          hasBeenVisible = true;
        }
        if (hasBeenVisible && entry.intersectionRatio < visibleThreshold) {
          hasBeenVisible = false;
          closingRef.current = false;
          dialog.close();
          onOpenChange(false);
        }
      },
      { root: dialog, threshold: [visibleThreshold, 1] },
    );
    observer.observe(sheet);

    const onScrollFallback = () => {
      const maxScroll = Math.max(1, sheet.offsetWidth);
      const ratio = side === "left"
        ? 1 - scroller.scrollLeft / maxScroll
        : scroller.scrollLeft / maxScroll;
      dialog.style.setProperty("--drawer-backdrop", String(Math.max(0, Math.min(1, ratio))));
    };

    const needsBackdropFallback = !CSS.supports("animation-timeline: scroll()");
    if (needsBackdropFallback) {
      scroller.addEventListener("scroll", onScrollFallback, { passive: true });
    }

    return () => {
      observer.disconnect();
      if (needsBackdropFallback) {
        scroller.removeEventListener("scroll", onScrollFallback);
      }
    };
  }, [onOpenChange, side]);

  useEffect(() => {
    const dialog = dialogRef.current;
    const scroller = scrollerRef.current;
    if (!dialog || !scroller) return;

    if (open) {
      if (dialog.open) return;
      closingRef.current = false;
      let cancelled = false;
      dialog.showModal();
      void (async () => {
        if (!CSS.supports("scroll-initial-target", "nearest")) {
          scroller.scrollTo({ left: closedLeft(scroller), behavior: "instant" });
          await new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          );
        }
        if (!cancelled && dialog.open) {
          scroller.scrollTo({ left: openLeft(scroller), behavior: "auto" });
        }
      })();
      return () => {
        cancelled = true;
      };
    }

    if (dialog.open && !closingRef.current) {
      requestClose();
    }
    return undefined;
  }, [closedLeft, open, openLeft, requestClose]);

  return (
    <dialog
      ref={dialogRef}
      data-side={side}
      aria-label={title}
      className="hud-drawer"
      onClick={(e) => {
        if (sheetRef.current && !sheetRef.current.contains(e.target as Node)) {
          requestClose();
        }
      }}
      onCancel={(e) => {
        if (e.cancelable) {
          e.preventDefault();
          requestClose();
        } else {
          onOpenChange(false);
        }
      }}
    >
      <div ref={scrollerRef} className="hud-drawer-scroller">
        <div ref={sheetRef} className="hud-drawer-sheet p-4">
          <div className="mb-4 flex items-center justify-between border-b border-border pb-3">
            <h2 className="label-hud text-foreground">{title}</h2>
            <button
              type="button"
              autoFocus
              onClick={requestClose}
              aria-label={`Close ${title}`}
              className="grid size-8 place-items-center rounded-lg border border-border bg-white/[0.04] text-muted-foreground transition hover:border-white/25 hover:text-foreground"
            >
              <X className="size-4" />
            </button>
          </div>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-0.5">{children}</div>
        </div>
      </div>
    </dialog>
  );
}
