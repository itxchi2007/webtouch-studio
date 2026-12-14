import type { StudioProject } from "../types";

export function generateProjectJs(project: StudioProject): string {
  const runtime = `/* webtouch-runtime */
(() => {
  const scrollEls = document.querySelectorAll('[data-wt-scroll="true"]');
  if (scrollEls.length > 0 && 'IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('wt-in-view');
          observer.unobserve(entry.target);
        }
      }
    }, { threshold: 0.15 });
    scrollEls.forEach((el) => observer.observe(el));
  } else {
    scrollEls.forEach((el) => el.classList.add('wt-in-view'));
  }

  document.querySelectorAll('[data-wt-tap="true"]').forEach((el) => {
    el.addEventListener('click', () => {
      el.classList.remove('wt-tapped');
      void el.offsetWidth;
      el.classList.add('wt-tapped');
    });
  });

  // Evaluate KWGT-style live formulas ({{time}}, {{date}}, {{day}}, {{year}})
  const updateFormulas = () => {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const dateStr = now.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    const dayStr = now.toLocaleDateString(undefined, { weekday: 'long' });
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const val = node.nodeValue || '';
      if (val.includes('{{') || val.includes('$df(')) {
        node.nodeValue = val
          .replace(/\\{\\{time\\}\\}|\\$df\\(hh:mm\\)\\$/gi, hh + ':' + mm)
          .replace(/\\{\\{date\\}\\}/gi, dateStr)
          .replace(/\\{\\{day\\}\\}/gi, dayStr)
          .replace(/\\{\\{year\\}\\}/gi, String(now.getFullYear()));
      }
    }
  };
  updateFormulas();
})();`;

  const preserved = (project.preservedScripts ?? [])
    .filter((s) => s.trim().length > 0)
    .join("\n\n");

  return preserved ? `${runtime}\n\n/* Preserved Scripts */\n${preserved}\n` : `${runtime}\n`;
}
