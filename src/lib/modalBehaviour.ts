import { confirmAction } from "../components/ConfirmDialog";

// Shared behaviour for every dialog, installed once in main.tsx:
//  - Escape closes the topmost dialog marked `data-esc-close`, by clicking its
//    overlay, so any "busy, don't close" guard in that handler still applies.
//    Dialogs that handle Escape themselves, and calls, aren't marked.
//  - A form somebody has typed in asks before a backdrop click or Escape throws
//    it away. Editors with their own check are marked `data-own-guard`.
//  - Tab stays inside the open dialog.
let installed = false;

const OVERLAYS = ".modal-overlay, .cf-overlay";
const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [contenteditable="true"], [tabindex="0"]';
const edited = new WeakSet<Element>();

const topOverlay = () => {
  const all = document.querySelectorAll<HTMLElement>(OVERLAYS);
  return all.length ? all[all.length - 1] : null;
};

const askToDiscard = async (overlay: HTMLElement) => {
  const discard = await confirmAction({
    title: "Discard your changes?",
    message: "What you've typed here will be lost.",
    confirmLabel: "Discard",
    cancelLabel: "Keep editing",
    danger: true
  });
  if (!discard) return;
  edited.delete(overlay);
  overlay.querySelector<HTMLElement>('[aria-label="Close"]')?.click();
};

export function installModalBehaviour() {
  if (installed || typeof document === "undefined") return;
  installed = true;

  document.addEventListener(
    "input",
    (event) => {
      const target = event.target as HTMLElement;
      const overlay = target.closest<HTMLElement>(OVERLAYS);
      if (overlay && target.closest("form") && !overlay.matches("[data-own-guard], .confirm-overlay, .cp-overlay")) edited.add(overlay);
    },
    true
  );

  const onBackdrop = (event: MouseEvent) => {
    const overlay = event.target as HTMLElement;
    if (!edited.has(overlay)) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.type === "click") void askToDiscard(overlay);
  };
  document.addEventListener("mousedown", onBackdrop, true);
  document.addEventListener("click", onBackdrop, true);

  document.addEventListener(
    "keydown",
    (event) => {
      const overlay = topOverlay();
      if (!overlay) return;
      if (event.key === "Escape" && (edited.has(overlay) || overlay.matches(".confirm-overlay"))) {
        event.preventDefault();
        event.stopPropagation();
        if (edited.has(overlay)) void askToDiscard(overlay);
        else overlay.click();
        return;
      }
      if (event.key !== "Tab") return;
      const items = [...overlay.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      const outside = !overlay.contains(document.activeElement);
      if (event.shiftKey ? outside || document.activeElement === first : outside || document.activeElement === last) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    },
    true
  );

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    const overlays = document.querySelectorAll<HTMLElement>("[data-esc-close]");
    const top = overlays[overlays.length - 1];
    if (!top) return;
    event.preventDefault();
    top.click();
  });
}
