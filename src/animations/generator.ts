import { ANIMATION_PRESETS, EASING_PRESETS } from "./presets";

export interface AnimationBinding {
  presetId: string;
  trigger: string;
  durationMs: number;
  delayMs: number;
  easing: string;
  iterationCount: number | "infinite";
}

function cssTime(value: number): string {
  return `${Math.max(0, Number.isFinite(value) ? value : 0)}ms`;
}

function validEasing(value: string): string {
  if (EASING_PRESETS.some((preset) => preset.value === value)) return value;
  if (/^cubic-bezier\(\s*-?(?:\d+\.?\d*|\.\d+)\s*,\s*-?(?:\d+\.?\d*|\.\d+)\s*,\s*-?(?:\d+\.?\d*|\.\d+)\s*,\s*-?(?:\d+\.?\d*|\.\d+)\s*\)$/.test(value)) return value;
  if (["ease", "ease-in", "ease-out", "ease-in-out", "linear"].includes(value)) return value;
  return "ease";
}

function validIteration(value: number | "infinite"): string {
  if (value === "infinite") return value;
  return String(Math.max(0, Number.isFinite(value) ? value : 1));
}

function triggerSelector(selector: string, trigger: string): { selector: string; scroll: boolean } {
  switch (trigger.toLowerCase()) {
    case "hover": return { selector: `${selector}:hover`, scroll: false };
    case "tap":
    case "active": return { selector: `${selector}:active`, scroll: false };
    case "focus": return { selector: `${selector}:focus-visible`, scroll: false };
    case "scroll": return { selector, scroll: true };
    default: return { selector, scroll: false };
  }
}

/** Generate the keyframes and the catalog class rule for a single preset. */
export function generatePresetCss(presetId: string): string {
  const preset = ANIMATION_PRESETS.find((item) => item.id === presetId);
  if (!preset) return "";
  return `${preset.keyframesCss}\n\n${preset.classRuleCss}`;
}

/** Generate CSS for a binding. `trigger` accepts load, hover, tap, focus, or scroll. */
export function generateBindingCss(selector: string, binding: AnimationBinding): string {
  const preset = ANIMATION_PRESETS.find((item) => item.id === binding.presetId);
  if (!preset || !selector.trim()) return "";
  const target = triggerSelector(selector.trim(), binding.trigger);
  const timeline = target.scroll || preset.category === "scroll";
  const rule = [
    `  animation-name: wt-${preset.id};`,
    `  animation-duration: ${cssTime(binding.durationMs)};`,
    `  animation-delay: ${cssTime(binding.delayMs)};`,
    `  animation-timing-function: ${validEasing(binding.easing)};`,
    `  animation-iteration-count: ${validIteration(binding.iterationCount)};`,
    "  animation-fill-mode: both;",
    ...(timeline ? ["  animation-timeline: view();", "  animation-range: entry 0% cover 35%;"] : []),
  ].join("\n");
  return `${preset.keyframesCss}\n\n${target.selector} {\n${rule}\n}`;
}

/** Generate only keyframes, optionally restricted to a list of preset ids. */
export function generateAllAnimationKeyframesCss(presetIds?: string[]): string {
  const selected = presetIds ? new Set(presetIds) : undefined;
  return ANIMATION_PRESETS.filter((preset) => !selected || selected.has(preset.id)).map((preset) => preset.keyframesCss).join("\n\n");
}

export interface GlassmorphismOptions {
  background?: string;
  blurPx?: number;
  saturation?: number;
  borderColor?: string;
  borderRadius?: string;
}

/** CSS declarations for a glass surface; caller supplies the selector. */
export function generateGlassmorphismCss(options: GlassmorphismOptions = {}): string {
  const background = options.background ?? "rgb(255 255 255 / 0.16)";
  const blur = Math.max(0, Number.isFinite(options.blurPx) ? options.blurPx! : 18);
  const saturation = Math.max(0, Number.isFinite(options.saturation) ? options.saturation! : 140);
  const border = options.borderColor ?? "rgb(255 255 255 / 0.28)";
  const radius = options.borderRadius ?? "20px";
  return `background: ${background};\nbackdrop-filter: blur(${blur}px) saturate(${saturation}%);\n-webkit-backdrop-filter: blur(${blur}px) saturate(${saturation}%);\nborder: 1px solid ${border};\nborder-radius: ${radius};\nbox-shadow: 0 8px 32px rgb(15 23 42 / 0.12);`;
}

export interface ShadowLayer { x?: number; y?: number; blur?: number; spread?: number; color?: string; inset?: boolean }

export function generateMultiShadowCss(layers: ShadowLayer[]): string {
  return layers.map((layer) => `${layer.inset ? "inset " : ""}${layer.x ?? 0}px ${layer.y ?? 4}px ${Math.max(0, layer.blur ?? 12)}px ${layer.spread ?? 0}px ${layer.color ?? "rgb(0 0 0 / 0.16)"}`).join(",\n  ");
}

export interface GradientStop { color: string; position?: string | number }

export function generateGradientCss(stops: GradientStop[], options: { angle?: number; animated?: boolean; size?: string } = {}): string {
  const normalized = stops.map((stop) => `${stop.color}${stop.position === undefined ? "" : ` ${typeof stop.position === "number" ? `${stop.position}%` : stop.position}`}`).join(", ");
  const angle = Number.isFinite(options.angle) ? options.angle : 135;
  const declarations = [`background-image: linear-gradient(${angle}deg, ${normalized});`];
  if (options.animated) declarations.push(`background-size: ${options.size ?? "200% 200%"};`, "animation: wt-gradient-flow 8s linear infinite;");
  return declarations.join("\n");
}

/** Add a global reduced-motion override for generated animation CSS. */
export function generateReducedMotionCss(): string {
  return "@media (prefers-reduced-motion: reduce) {\n  *, *::before, *::after { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; scroll-behavior: auto !important; }\n}";
}
