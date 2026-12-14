import type { Breakpoint, ElementState, ResponsiveStateStyles, StyleProps } from "../types";

const SPACING_SCALE: Record<string, string> = {
  "0": "0px",
  "0.5": "2px",
  "1": "4px",
  "1.5": "6px",
  "2": "8px",
  "2.5": "10px",
  "3": "12px",
  "3.5": "14px",
  "4": "16px",
  "5": "20px",
  "6": "24px",
  "7": "28px",
  "8": "32px",
  "9": "36px",
  "10": "40px",
  "11": "44px",
  "12": "48px",
  "14": "56px",
  "16": "64px",
  "20": "80px",
  "24": "96px",
  "28": "112px",
  "32": "128px",
};

const TEXT_SIZES: Record<string, [string, string]> = {
  "text-xs": ["12px", "16px"],
  "text-sm": ["14px", "20px"],
  "text-base": ["16px", "24px"],
  "text-lg": ["18px", "28px"],
  "text-xl": ["20px", "28px"],
  "text-2xl": ["24px", "32px"],
  "text-3xl": ["30px", "36px"],
  "text-4xl": ["36px", "40px"],
  "text-5xl": ["48px", "1.1"],
  "text-6xl": ["60px", "1.05"],
};

const RADII: Record<string, string> = {
  "rounded-none": "0px",
  "rounded-sm": "2px",
  rounded: "4px",
  "rounded-md": "6px",
  "rounded-lg": "8px",
  "rounded-xl": "12px",
  "rounded-2xl": "16px",
  "rounded-3xl": "24px",
  "rounded-full": "9999px",
};

const COLOR_SWATCHES: Record<string, string> = {
  white: "#ffffff",
  black: "#000000",
  transparent: "transparent",
  "slate-950": "#020617",
  "slate-900": "#0f172a",
  "slate-800": "#1e293b",
  "slate-700": "#334155",
  "slate-400": "#94a3b8",
  "slate-200": "#e2e8f0",
  "zinc-950": "#09090b",
  "zinc-900": "#18181b",
  "zinc-800": "#27272a",
  "zinc-400": "#a1a1aa",
  "zinc-100": "#f4f4f5",
  "indigo-500": "#6366f1",
  "indigo-600": "#4f46e5",
  "violet-500": "#8b5cf6",
  "purple-500": "#a855f7",
  "cyan-400": "#22d3ee",
  "emerald-500": "#10b981",
  "rose-500": "#f43f5e",
  "amber-400": "#fbbf24",
};

function resolveSizeToken(raw: string): string | undefined {
  if (raw === "full") return "100%";
  if (raw === "screen") return "100vw";
  if (raw === "auto") return "auto";
  if (raw.startsWith("[") && raw.endsWith("]")) return raw.slice(1, -1);
  return SPACING_SCALE[raw];
}

function applyUtilityToken(token: string, out: Partial<StyleProps>): boolean {
  if (token === "flex") { out.display = "flex"; return true; }
  if (token === "inline-flex") { out.display = "inline-flex"; return true; }
  if (token === "grid") { out.display = "grid"; return true; }
  if (token === "block") { out.display = "block"; return true; }
  if (token === "hidden") { out.display = "none"; return true; }
  if (token === "flex-col") { out.flexDirection = "column"; return true; }
  if (token === "flex-row") { out.flexDirection = "row"; return true; }
  if (token === "flex-wrap") { out.flexWrap = "wrap"; return true; }
  if (token === "items-center") { out.alignItems = "center"; return true; }
  if (token === "items-start") { out.alignItems = "flex-start"; return true; }
  if (token === "items-end") { out.alignItems = "flex-end"; return true; }
  if (token === "justify-center") { out.justifyContent = "center"; return true; }
  if (token === "justify-between") { out.justifyContent = "space-between"; return true; }
  if (token === "justify-start") { out.justifyContent = "flex-start"; return true; }
  if (token === "justify-end") { out.justifyContent = "flex-end"; return true; }
  if (token === "text-center") { out.textAlign = "center"; return true; }
  if (token === "text-left") { out.textAlign = "left"; return true; }
  if (token === "text-right") { out.textAlign = "right"; return true; }
  if (token === "font-bold") { out.fontWeight = "700"; return true; }
  if (token === "font-semibold") { out.fontWeight = "600"; return true; }
  if (token === "font-medium") { out.fontWeight = "500"; return true; }
  if (token === "font-normal") { out.fontWeight = "400"; return true; }
  if (token === "uppercase") { out.textTransform = "uppercase"; return true; }
  if (token === "relative") { out.position = "relative"; return true; }
  if (token === "absolute") { out.position = "absolute"; return true; }
  if (token === "overflow-hidden") { out.overflow = "hidden"; return true; }
  if (token === "cursor-pointer") { out.cursor = "pointer"; return true; }
  if (token === "backdrop-blur-md") { out.backdropFilter = "blur(12px)"; return true; }
  if (token === "backdrop-blur-lg") { out.backdropFilter = "blur(16px)"; return true; }
  if (token === "backdrop-blur-xl") { out.backdropFilter = "blur(24px)"; return true; }
  if (token === "shadow-sm") { out.boxShadow = "0 1px 2px rgba(0,0,0,0.25)"; return true; }
  if (token === "shadow-md") { out.boxShadow = "0 6px 16px rgba(0,0,0,0.3)"; return true; }
  if (token === "shadow-lg") { out.boxShadow = "0 12px 32px rgba(0,0,0,0.4)"; return true; }
  if (token === "shadow-xl") { out.boxShadow = "0 20px 44px rgba(0,0,0,0.5)"; return true; }

  if (TEXT_SIZES[token]) {
    out.fontSize = TEXT_SIZES[token][0];
    out.lineHeight = TEXT_SIZES[token][1];
    return true;
  }

  if (RADII[token]) {
    const r = RADII[token];
    out.borderTopLeftRadius = r;
    out.borderTopRightRadius = r;
    out.borderBottomRightRadius = r;
    out.borderBottomLeftRadius = r;
    return true;
  }

  const gridCols = token.match(/^grid-cols-(\d+)$/);
  if (gridCols) {
    out.gridTemplateColumns = `repeat(${gridCols[1]}, minmax(0, 1fr))`;
    return true;
  }

  const gapMatch = token.match(/^gap-(.+)$/);
  if (gapMatch) {
    const val = resolveSizeToken(gapMatch[1]);
    if (val) { out.gap = val; return true; }
  }

  const padMatch = token.match(/^p([xytrbl]?)-(.+)$/);
  if (padMatch) {
    const val = resolveSizeToken(padMatch[2]);
    if (val) {
      const side = padMatch[1];
      if (!side || side === "y" || side === "t") out.paddingTop = val;
      if (!side || side === "y" || side === "b") out.paddingBottom = val;
      if (!side || side === "x" || side === "l") out.paddingLeft = val;
      if (!side || side === "x" || side === "r") out.paddingRight = val;
      return true;
    }
  }

  const marMatch = token.match(/^m([xytrbl]?)-(.+)$/);
  if (marMatch) {
    const val = resolveSizeToken(marMatch[2]);
    if (val) {
      const side = marMatch[1];
      if (!side || side === "y" || side === "t") out.marginTop = val;
      if (!side || side === "y" || side === "b") out.marginBottom = val;
      if (!side || side === "x" || side === "l") out.marginLeft = val;
      if (!side || side === "x" || side === "r") out.marginRight = val;
      return true;
    }
  }

  const wMatch = token.match(/^w-(.+)$/);
  if (wMatch) {
    const val = resolveSizeToken(wMatch[1]);
    if (val) { out.width = val; return true; }
  }
  const hMatch = token.match(/^h-(.+)$/);
  if (hMatch) {
    const val = resolveSizeToken(hMatch[1]);
    if (val) { out.height = val; return true; }
  }

  const bgMatch = token.match(/^bg-(.+)$/);
  if (bgMatch) {
    const rawColor = bgMatch[1];
    if (rawColor.startsWith("[") && rawColor.endsWith("]")) {
      out.backgroundColor = rawColor.slice(1, -1);
      return true;
    }
    if (COLOR_SWATCHES[rawColor]) {
      out.backgroundColor = COLOR_SWATCHES[rawColor];
      return true;
    }
  }

  const textColMatch = token.match(/^text-(.+)$/);
  if (textColMatch) {
    const rawColor = textColMatch[1];
    if (rawColor.startsWith("[") && rawColor.endsWith("]")) {
      out.color = rawColor.slice(1, -1);
      return true;
    }
    if (COLOR_SWATCHES[rawColor]) {
      out.color = COLOR_SWATCHES[rawColor];
      return true;
    }
  }

  return false;
}

/**
 * Extracts editable StyleProps from common Tailwind/utility classes while returning
 * all original class names so unmapped utility classes remain preserved.
 */
export function applyClassHints(
  classAttr: string | undefined,
  styles: ResponsiveStateStyles
): string[] {
  if (!classAttr) return [];
  const classes = classAttr.trim().split(/\s+/).filter(Boolean);

  for (const cls of classes) {
    const parts = cls.split(":");
    let breakpoint: Breakpoint = "desktop";
    let state: ElementState = "default";
    let token = cls;

    if (parts.length > 1) {
      token = parts[parts.length - 1];
      for (const prefix of parts.slice(0, -1)) {
        if (prefix === "sm" || prefix === "max-sm") breakpoint = "mobile";
        else if (prefix === "md") breakpoint = "tablet";
        else if (prefix === "lg" || prefix === "xl") breakpoint = "desktop";
        else if (prefix === "hover") state = "hover";
        else if (prefix === "active") state = "active";
        else if (prefix === "focus") state = "focus";
      }
    }

    const bucket = (styles[breakpoint][state] ??= {});
    applyUtilityToken(token, bucket);
  }

  return classes;
}
