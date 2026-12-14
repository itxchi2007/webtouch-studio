import type { AnimationBinding } from "../types";

export interface CustomKeyframeSpec {
  fromX?: number;
  fromY?: number;
  fromScale?: number;
  fromRotate?: number;
  fromRotateX?: number;
  fromRotateY?: number;
  fromOpacity?: number;
  fromBlur?: number;
  toX?: number;
  toY?: number;
  toScale?: number;
  toRotate?: number;
  toRotateX?: number;
  toRotateY?: number;
  toOpacity?: number;
  toBlur?: number;
  direction?: "normal" | "reverse" | "alternate" | "alternate-reverse";
  glowColor?: string;
}

export interface FxRecipe {
  id: string;
  name: string;
  badge: string;
  description: string;
  binding: Omit<AnimationBinding, "id">;
  stylePatch?: Record<string, string>;
}

export const MOTION_FX_RECIPES: FxRecipe[] = [
  {
    id: "fx-3d-tilt-lift",
    name: "3D Tilt & Lift",
    badge: "3D Hover",
    description: "Perspective 3D tilt with elevated depth shadow on hover",
    binding: {
      presetId: "custom-keyframe",
      trigger: "hover",
      durationMs: 320,
      delayMs: 0,
      easing: "cubic-bezier(0.34, 1.56, 0.64, 1)",
      iterationCount: 1,
      customProps: {
        fromY: 0,
        fromScale: 1,
        fromRotateX: 0,
        fromRotateY: 0,
        toY: -8,
        toScale: 1.03,
        toRotateX: 5,
        toRotateY: -5,
        direction: "normal",
      },
    },
  },
  {
    id: "fx-elastic-pop",
    name: "Elastic Spring Pop",
    badge: "Spring",
    description: "Bouncy Material Expressive entrance pop",
    binding: {
      presetId: "custom-keyframe",
      trigger: "mount",
      durationMs: 680,
      delayMs: 40,
      easing: "cubic-bezier(0.34, 1.75, 0.64, 1)",
      iterationCount: 1,
      customProps: {
        fromY: 22,
        fromScale: 0.78,
        fromOpacity: 0,
        fromBlur: 6,
        toY: 0,
        toScale: 1,
        toOpacity: 1,
        toBlur: 0,
      },
    },
  },
  {
    id: "fx-neon-aura",
    name: "Neon Aura Pulse",
    badge: "Glow Loop",
    description: "Breathing luminous halo around buttons or cards",
    binding: {
      presetId: "custom-keyframe",
      trigger: "loop",
      durationMs: 2400,
      delayMs: 0,
      easing: "ease-in-out",
      iterationCount: "infinite",
      customProps: {
        fromScale: 1,
        toScale: 1.025,
        direction: "alternate",
        glowColor: "rgba(129, 140, 248, 0.65)",
      },
    },
  },
  {
    id: "fx-levitate",
    name: "Zero-G Levitate",
    badge: "Float",
    description: "Smooth floating bob with subtle micro-rotation",
    binding: {
      presetId: "custom-keyframe",
      trigger: "loop",
      durationMs: 3200,
      delayMs: 0,
      easing: "ease-in-out",
      iterationCount: "infinite",
      customProps: {
        fromY: 0,
        fromRotate: -0.6,
        toY: -10,
        toRotate: 0.8,
        direction: "alternate",
      },
    },
  },
  {
    id: "fx-tactile-bounce",
    name: "Tactile Jelly Press",
    badge: "Tap",
    description: "Squishy feedback when tapped or clicked",
    binding: {
      presetId: "custom-keyframe",
      trigger: "tap",
      durationMs: 260,
      delayMs: 0,
      easing: "cubic-bezier(0.34, 1.8, 0.64, 1)",
      iterationCount: 1,
      customProps: {
        fromScale: 1,
        toScale: 0.91,
        direction: "alternate",
      },
    },
  },
  {
    id: "fx-scroll-glide",
    name: "Scroll Reveal Glide",
    badge: "Scroll",
    description: "Unblurs and glides up when scrolled into view",
    binding: {
      presetId: "custom-keyframe",
      trigger: "scroll",
      durationMs: 750,
      delayMs: 0,
      easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      iterationCount: 1,
      customProps: {
        fromY: 36,
        fromScale: 0.94,
        fromOpacity: 0,
        fromBlur: 8,
        toY: 0,
        toScale: 1,
        toOpacity: 1,
        toBlur: 0,
      },
    },
  },
];

function buildTransform(spec: CustomKeyframeSpec, phase: "from" | "to"): string {
  const x = phase === "from" ? spec.fromX ?? 0 : spec.toX ?? 0;
  const y = phase === "from" ? spec.fromY ?? 0 : spec.toY ?? 0;
  const sc = phase === "from" ? spec.fromScale ?? 1 : spec.toScale ?? 1;
  const rot = phase === "from" ? spec.fromRotate ?? 0 : spec.toRotate ?? 0;
  const rx = phase === "from" ? spec.fromRotateX ?? 0 : spec.toRotateX ?? 0;
  const ry = phase === "from" ? spec.fromRotateY ?? 0 : spec.toRotateY ?? 0;

  const parts: string[] = [];
  if (rx !== 0 || ry !== 0) parts.push("perspective(900px)");
  if (x !== 0 || y !== 0) parts.push(`translate3d(${x}px, ${y}px, 0)`);
  if (sc !== 1) parts.push(`scale(${sc})`);
  if (rot !== 0) parts.push(`rotate(${rot}deg)`);
  if (rx !== 0) parts.push(`rotateX(${rx}deg)`);
  if (ry !== 0) parts.push(`rotateY(${ry}deg)`);
  return parts.length > 0 ? parts.join(" ") : "none";
}

export function generateCustomKeyframeCss(
  selector: string,
  binding: AnimationBinding
): string {
  const cp = (binding.customProps ?? {}) as CustomKeyframeSpec;
  const kfName = `wt-custom-${binding.id.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  const fromTransform = buildTransform(cp, "from");
  const toTransform = buildTransform(cp, "to");
  const fromOpacity = cp.fromOpacity ?? 1;
  const toOpacity = cp.toOpacity ?? 1;
  const fromBlur = cp.fromBlur ?? 0;
  const toBlur = cp.toBlur ?? 0;
  const glow = cp.glowColor;

  const fromLines = [
    `    transform: ${fromTransform};`,
    `    opacity: ${fromOpacity};`,
    fromBlur > 0 || toBlur > 0 ? `    filter: blur(${fromBlur}px);` : "",
    glow ? `    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.25);` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const toLines = [
    `    transform: ${toTransform};`,
    `    opacity: ${toOpacity};`,
    fromBlur > 0 || toBlur > 0 ? `    filter: blur(${toBlur}px);` : "",
    glow ? `    box-shadow: 0 0 32px ${glow}, 0 12px 32px rgba(0, 0, 0, 0.35);` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const keyframes = `@keyframes ${kfName} {\n  from {\n${fromLines}\n  }\n  to {\n${toLines}\n  }\n}`;

  const dir = cp.direction ?? "normal";
  const animDecl = [
    `  animation-name: ${kfName};`,
    `  animation-duration: ${Math.max(50, binding.durationMs)}ms;`,
    `  animation-delay: ${Math.max(0, binding.delayMs)}ms;`,
    `  animation-timing-function: ${binding.easing};`,
    `  animation-iteration-count: ${binding.iterationCount};`,
    `  animation-direction: ${dir};`,
    `  animation-fill-mode: both;`,
  ].join("\n");

  let targetSel = selector;
  if (binding.trigger === "hover") targetSel = `${selector}:hover`;
  else if (binding.trigger === "tap") targetSel = `${selector}:active, ${selector}.wt-tapped`;
  else if (binding.trigger === "scroll") targetSel = `${selector}.wt-in-view, ${selector}`;

  return `${keyframes}\n\n${targetSel} {\n${animDecl}\n}`;
}
