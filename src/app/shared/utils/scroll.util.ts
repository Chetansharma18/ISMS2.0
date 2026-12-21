/**
 * Scrolls the page back to the top. The portal layout scrolls inside its `<main>` elements, not the window,
 * so `window.scrollTo` alone leaves a wizard's next step opened halfway down. Safe to call in tests / SSR.
 */
export function scrollPageToTop(behavior: ScrollBehavior = 'smooth'): void {
  if (typeof document === 'undefined') return;
  const targets: (Element | Window)[] = [...Array.from(document.querySelectorAll('main')), window];
  for (const target of targets) {
    try {
      if (typeof target.scrollTo === 'function') target.scrollTo({ top: 0, behavior });
    } catch {
      /* scrollTo with options not supported (old browsers, jsdom) */
    }
  }
}
