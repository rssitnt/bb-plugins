// Adapted from n30g30/bb-plugin-minus 0.2.1 (MIT), see LICENSE-Minus.
import { localized } from "./labels.ts";

const toggle = localized('button[aria-label="Toggle queued messages"]');

export function mountQueueCollapse(): () => void {
  const seen = new WeakSet<Element>();
  const collapsed = new WeakSet<HTMLButtonElement>();
  const pass = () => {
    for (const button of document.querySelectorAll<HTMLButtonElement>(toggle)) {
      if (!button.hasAttribute("aria-expanded") || seen.has(button)) continue;
      seen.add(button);
      if (button.getAttribute("aria-expanded") === "true") {
        button.click();
        collapsed.add(button);
      }
    }
  };
  // Leave subsequent manual changes alone, even when the user collapses again.
  const manual = (event: Event) => {
    const button = event.target instanceof Element && event.target.closest<HTMLButtonElement>(toggle);
    if (button) collapsed.delete(button);
  };
  document.addEventListener("click", manual, true);
  const observer = new MutationObserver(pass);
  observer.observe(document.body, { childList: true, subtree: true, attributes: true,
    attributeFilter: ["aria-label", "aria-expanded"] });
  pass();
  return () => {
    observer.disconnect();
    document.removeEventListener("click", manual, true);
    for (const button of document.querySelectorAll<HTMLButtonElement>(toggle)) {
      if (collapsed.has(button) && button.getAttribute("aria-expanded") === "false") button.click();
    }
  };
}
