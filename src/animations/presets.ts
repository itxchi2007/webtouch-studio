export type AnimationCategory = "entrance" | "hover" | "tap" | "loop" | "scroll";

export interface AnimationPreset {
  id: string;
  name: string;
  category: AnimationCategory;
  description: string;
  defaultDurationMs: number;
  defaultDelayMs: number;
  defaultEasing: string;
  defaultIterationCount: number | "infinite";
  keyframesCss: string;
  classRuleCss: string;
}

export const EASING_PRESETS: { id: string; label: string; value: string }[] = [
  { id: "spring", label: "Spring", value: "cubic-bezier(0.34, 1.56, 0.64, 1)" },
  { id: "snappy", label: "Snappy", value: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
  { id: "smooth", label: "Smooth", value: "cubic-bezier(0.4, 0, 0.2, 1)" },
  { id: "bounce", label: "Bounce", value: "cubic-bezier(0.34, 1.8, 0.64, 1)" },
  { id: "linear", label: "Linear", value: "linear" },
  { id: "ease", label: "Ease", value: "ease" },
  { id: "ease-in-out", label: "Ease In Out", value: "ease-in-out" },
  { id: "custom", label: "Custom cubic bezier", value: "cubic-bezier(0.25, 0.1, 0.25, 1)" },
];

type Frames = { from: string; to: string; middle?: string };
type Definition = [string, string, AnimationCategory, string, Frames, number, string, number | "infinite"];

const definitions: Definition[] = [
  ["fade-in", "Fade In", "entrance", "Fade into view.", { from: "opacity: 0", to: "opacity: 1" }, 500, "smooth", 1],
  ["slide-up", "Slide Up", "entrance", "Rise gently into place.", { from: "opacity: 0; transform: translateY(24px)", to: "opacity: 1; transform: translateY(0)" }, 600, "smooth", 1],
  ["slide-down", "Slide Down", "entrance", "Drop into place from above.", { from: "opacity: 0; transform: translateY(-24px)", to: "opacity: 1; transform: translateY(0)" }, 600, "smooth", 1],
  ["slide-left", "Slide Left", "entrance", "Enter from the right edge.", { from: "opacity: 0; transform: translateX(28px)", to: "opacity: 1; transform: translateX(0)" }, 600, "smooth", 1],
  ["slide-right", "Slide Right", "entrance", "Enter from the left edge.", { from: "opacity: 0; transform: translateX(-28px)", to: "opacity: 1; transform: translateX(0)" }, 600, "smooth", 1],
  ["zoom-pop", "Zoom Pop", "entrance", "Pop in with a soft spring.", { from: "opacity: 0; transform: scale(.82)", middle: "opacity: 1; transform: scale(1.04)", to: "opacity: 1; transform: scale(1)" }, 550, "spring", 1],
  ["blur-in", "Blur In", "entrance", "Resolve from a soft blur.", { from: "opacity: 0; filter: blur(12px)", to: "opacity: 1; filter: blur(0)" }, 700, "smooth", 1],
  ["flip-in", "Flip In", "entrance", "Flip forward into view.", { from: "opacity: 0; transform: perspective(700px) rotateX(-70deg)", to: "opacity: 1; transform: perspective(700px) rotateX(0)" }, 700, "snappy", 1],
  ["lift-glow", "Lift & Glow", "hover", "Lift the surface and brighten its shadow.", { from: "transform: translateY(0); box-shadow: 0 4px 14px rgb(0 0 0 / .12)", to: "transform: translateY(-5px); box-shadow: 0 14px 32px rgb(0 0 0 / .2)" }, 220, "smooth", 1],
  ["border-shine", "Border Shine", "hover", "Sweep a highlight across the surface.", { from: "background-position: 180% 0", to: "background-position: -80% 0" }, 700, "linear", 1],
  ["magnetic-scale", "Magnetic Scale", "hover", "Scale up slightly on hover.", { from: "transform: scale(1)", to: "transform: scale(1.045)" }, 260, "spring", 1],
  ["color-shift", "Color Shift", "hover", "Shift a surface toward its accent color.", { from: "filter: hue-rotate(0deg) saturate(1)", to: "filter: hue-rotate(18deg) saturate(1.2)" }, 420, "smooth", 1],
  ["press-squish", "Press Squish", "tap", "Compress briefly while pressed.", { from: "transform: scale(1)", middle: "transform: scale(.94)", to: "transform: scale(1)" }, 180, "snappy", 1],
  ["tilt-3d", "Tilt 3D", "hover", "Tilt forward with a small depth cue.", { from: "transform: perspective(800px) rotateX(0) rotateY(0)", to: "transform: perspective(800px) rotateX(3deg) rotateY(-4deg)" }, 280, "smooth", 1],
  ["float-gentle", "Gentle Float", "loop", "Drift up and down in a relaxed loop.", { from: "transform: translateY(0)", middle: "transform: translateY(-9px)", to: "transform: translateY(0)" }, 3600, "ease-in-out", "infinite"],
  ["pulse-soft", "Soft Pulse", "loop", "Subtly pulse in size and opacity.", { from: "opacity: 1; transform: scale(1)", middle: "opacity: .82; transform: scale(1.035)", to: "opacity: 1; transform: scale(1)" }, 2200, "ease-in-out", "infinite"],
  ["shimmer-sweep", "Shimmer Sweep", "loop", "Move a soft light across the surface.", { from: "background-position: 200% 0", to: "background-position: -100% 0" }, 2600, "linear", "infinite"],
  ["gradient-flow", "Gradient Flow", "loop", "Cycle a broad gradient background.", { from: "background-position: 0% 50%", middle: "background-position: 100% 50%", to: "background-position: 0% 50%" }, 8000, "linear", "infinite"],
  ["spin-slow", "Slow Spin", "loop", "Rotate continuously at a calm pace.", { from: "transform: rotate(0deg)", to: "transform: rotate(360deg)" }, 12000, "linear", "infinite"],
  ["breathe", "Breathe", "loop", "Expand and soften as it breathes.", { from: "opacity: .9; transform: scale(.98)", middle: "opacity: 1; transform: scale(1.025)", to: "opacity: .9; transform: scale(.98)" }, 4000, "ease-in-out", "infinite"],
  ["scroll-fade", "Scroll Fade", "scroll", "Fade in as the element enters the viewport.", { from: "opacity: 0", to: "opacity: 1" }, 700, "smooth", 1],
  ["scroll-rise", "Scroll Rise", "scroll", "Rise into place as the element enters view.", { from: "opacity: 0; transform: translateY(48px)", to: "opacity: 1; transform: translateY(0)" }, 800, "smooth", 1],
  ["scroll-scale", "Scroll Scale", "scroll", "Grow softly as the element enters view.", { from: "opacity: 0; transform: scale(.9)", to: "opacity: 1; transform: scale(1)" }, 700, "smooth", 1],
  ["scroll-slide-left", "Scroll Slide Left", "scroll", "Slide in from the right on scroll.", { from: "opacity: 0; transform: translateX(48px)", to: "opacity: 1; transform: translateX(0)" }, 800, "smooth", 1],
  ["scroll-blur", "Scroll Blur", "scroll", "Clear from a soft blur on scroll.", { from: "opacity: 0; filter: blur(10px)", to: "opacity: 1; filter: blur(0)" }, 900, "smooth", 1],
  ["tap-nudge", "Tap Nudge", "tap", "Give tactile feedback on press.", { from: "transform: translateY(0)", middle: "transform: translateY(2px)", to: "transform: translateY(0)" }, 150, "snappy", 1],
  ["tap-ripple", "Tap Ripple", "tap", "Briefly brighten and compress on press.", { from: "filter: brightness(1); transform: scale(1)", middle: "filter: brightness(1.12); transform: scale(.97)", to: "filter: brightness(1); transform: scale(1)" }, 220, "snappy", 1],
];

function frameBody(css: string): string {
  return css.split(";").map((declaration) => declaration.trim()).filter(Boolean).map((declaration) => `    ${declaration};`).join("\n");
}

export const ANIMATION_PRESETS: AnimationPreset[] = definitions.map(([id, name, category, description, frames, duration, easing, iterations]) => {
  const keyframesCss = `@keyframes wt-${id} {\n  0% {\n${frameBody(frames.from)}\n  }${frames.middle ? `\n  50% {\n${frameBody(frames.middle)}\n  }` : ""}\n  100% {\n${frameBody(frames.to)}\n  }\n}`;
  const defaultIterationCount = iterations;
  const easingValue = EASING_PRESETS.find((item) => item.id === easing)?.value ?? easing;
  const animationDeclarations = `animation-name: wt-${id}; animation-duration: ${duration}ms; animation-delay: 0ms; animation-timing-function: ${easingValue}; animation-iteration-count: ${iterations}; animation-fill-mode: both;`;
  const interaction = category === "hover" || category === "tap";
  const classRuleCss = interaction
    ? `.wt-anim-${id} { animation-name: none; }\n.wt-anim-${id}${category === "hover" ? ":hover" : ":active"} { ${animationDeclarations} }`
    : `.wt-anim-${id} { ${animationDeclarations}${category === "scroll" ? " animation-timeline: view(); animation-range: entry 0% cover 35%;" : ""} }`;
  return { id, name, category, description, defaultDurationMs: duration, defaultDelayMs: 0, defaultEasing: EASING_PRESETS.find((item) => item.id === easing)?.value ?? easing, defaultIterationCount, keyframesCss, classRuleCss };
});
