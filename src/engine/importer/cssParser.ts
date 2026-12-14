import type { Breakpoint, ElementState, StyleProps } from "../types";

export interface ParsedCssRule {
  selector: string;
  baseSelector: string;
  pseudoState: ElementState;
  breakpoint: Breakpoint;
  declarations: Partial<StyleProps>;
  rawDeclarations: Record<string, string>;
  specificity: number;
}

export interface ParsedCssSheet {
  rules: ParsedCssRule[];
  tokens: Record<string, string>;
  preservedAtRules: string[];
}

const DIRECT_PROP_MAP: Record<string, keyof StyleProps> = {
  display: "display",
  "flex-direction": "flexDirection",
  "flex-wrap": "flexWrap",
  "justify-content": "justifyContent",
  "align-items": "alignItems",
  "align-self": "alignSelf",
  "flex-grow": "flexGrow",
  gap: "gap",
  "row-gap": "rowGap",
  "column-gap": "columnGap",
  "grid-template-columns": "gridTemplateColumns",
  "grid-template-rows": "gridTemplateRows",
  position: "position",
  top: "top",
  right: "right",
  bottom: "bottom",
  left: "left",
  "z-index": "zIndex",
  overflow: "overflow",
  width: "width",
  height: "height",
  "min-width": "minWidth",
  "max-width": "maxWidth",
  "min-height": "minHeight",
  "max-height": "maxHeight",
  "aspect-ratio": "aspectRatio",
  "margin-top": "marginTop",
  "margin-right": "marginRight",
  "margin-bottom": "marginBottom",
  "margin-left": "marginLeft",
  "padding-top": "paddingTop",
  "padding-right": "paddingRight",
  "padding-bottom": "paddingBottom",
  "padding-left": "paddingLeft",
  "background-color": "backgroundColor",
  "background-image": "backgroundImage",
  "background-size": "backgroundSize",
  "background-position": "backgroundPosition",
  "backdrop-filter": "backdropFilter",
  "-webkit-backdrop-filter": "backdropFilter",
  opacity: "opacity",
  "mix-blend-mode": "mixBlendMode",
  filter: "filter",
  cursor: "cursor",
  "border-top-width": "borderTopWidth",
  "border-right-width": "borderRightWidth",
  "border-bottom-width": "borderBottomWidth",
  "border-left-width": "borderLeftWidth",
  "border-style": "borderStyle",
  "border-color": "borderColor",
  "border-top-left-radius": "borderTopLeftRadius",
  "border-top-right-radius": "borderTopRightRadius",
  "border-bottom-right-radius": "borderBottomRightRadius",
  "border-bottom-left-radius": "borderBottomLeftRadius",
  "box-shadow": "boxShadow",
  color: "color",
  "font-family": "fontFamily",
  "font-size": "fontSize",
  "font-weight": "fontWeight",
  "line-height": "lineHeight",
  "letter-spacing": "letterSpacing",
  "text-align": "textAlign",
  "text-decoration": "textDecoration",
  "text-transform": "textTransform",
  "text-shadow": "textShadow",
  transform: "transform",
  "transform-origin": "transformOrigin",
  "transition-property": "transitionProperty",
  "transition-duration": "transitionDuration",
  "transition-timing-function": "transitionTimingFunction",
};

function expandFourSideBox(value: string): [string, string, string, string] {
  const parts = value.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return [parts[0], parts[0], parts[0], parts[0]];
  if (parts.length === 2) return [parts[0], parts[1], parts[0], parts[1]];
  if (parts.length === 3) return [parts[0], parts[1], parts[2], parts[1]];
  return [parts[0] ?? "0px", parts[1] ?? "0px", parts[2] ?? "0px", parts[3] ?? "0px"];
}

export function parseCssDeclarations(block: string): {
  declarations: Partial<StyleProps>;
  rawDeclarations: Record<string, string>;
} {
  const declarations: Partial<StyleProps> = {};
  const rawDeclarations: Record<string, string> = {};

  // Split declarations safely respecting parentheses (e.g. rgb(...), url(...))
  const statements: string[] = [];
  let current = "";
  let depth = 0;
  let quote: string | null = null;
  for (let i = 0; i < block.length; i++) {
    const ch = block[i];
    if (quote) {
      current += ch;
      if (ch === quote && block[i - 1] !== "\\") quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === "(") depth++;
    else if (ch === ")" && depth > 0) depth--;
    else if (ch === ";" && depth === 0) {
      if (current.trim()) statements.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  if (current.trim()) statements.push(current.trim());

  for (const stmt of statements) {
    const colonIdx = stmt.indexOf(":");
    if (colonIdx <= 0) continue;
    const prop = stmt.slice(0, colonIdx).trim().toLowerCase();
    const val = stmt.slice(colonIdx + 1).replace(/!important/gi, "").trim();
    if (!val) continue;
    rawDeclarations[prop] = val;

    if (DIRECT_PROP_MAP[prop]) {
      declarations[DIRECT_PROP_MAP[prop]] = val;
      continue;
    }

    if (prop === "margin") {
      const [t, r, b, l] = expandFourSideBox(val);
      declarations.marginTop = t;
      declarations.marginRight = r;
      declarations.marginBottom = b;
      declarations.marginLeft = l;
    } else if (prop === "padding") {
      const [t, r, b, l] = expandFourSideBox(val);
      declarations.paddingTop = t;
      declarations.paddingRight = r;
      declarations.paddingBottom = b;
      declarations.paddingLeft = l;
    } else if (prop === "border-radius") {
      const [tl, tr, br, bl] = expandFourSideBox(val.split("/")[0]);
      declarations.borderTopLeftRadius = tl;
      declarations.borderTopRightRadius = tr;
      declarations.borderBottomRightRadius = br;
      declarations.borderBottomLeftRadius = bl;
    } else if (prop === "border-width") {
      const [t, r, b, l] = expandFourSideBox(val);
      declarations.borderTopWidth = t;
      declarations.borderRightWidth = r;
      declarations.borderBottomWidth = b;
      declarations.borderLeftWidth = l;
    } else if (prop === "border") {
      if (val === "none" || val === "0") {
        declarations.borderTopWidth = "0px";
        declarations.borderRightWidth = "0px";
        declarations.borderBottomWidth = "0px";
        declarations.borderLeftWidth = "0px";
        declarations.borderStyle = "none";
      } else {
        const match = val.match(/^([^\s]+)\s+(solid|dashed|dotted|double|groove|ridge|none)\s+(.+)$/i);
        if (match) {
          declarations.borderTopWidth = match[1];
          declarations.borderRightWidth = match[1];
          declarations.borderBottomWidth = match[1];
          declarations.borderLeftWidth = match[1];
          declarations.borderStyle = match[2].toLowerCase();
          declarations.borderColor = match[3].trim();
        }
      }
    } else if (prop === "background") {
      if (/gradient\(|url\(/i.test(val)) {
        declarations.backgroundImage = val;
      } else {
        declarations.backgroundColor = val;
      }
    } else if (prop === "transition") {
      const durMatch = val.match(/(\d*\.?\d+m?s)/i);
      if (durMatch) declarations.transitionDuration = durMatch[1];
    }
  }

  return { declarations, rawDeclarations };
}

function stripCssComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

function splitTopLevelBlocks(css: string): Array<{ header: string; body: string }> {
  const blocks: Array<{ header: string; body: string }> = [];
  let i = 0;
  const len = css.length;

  while (i < len) {
    while (i < len && /\s/.test(css[i])) i++;
    if (i >= len) break;

    let header = "";
    while (i < len && css[i] !== "{" && css[i] !== ";") {
      header += css[i++];
    }
    if (i >= len) break;
    if (css[i] === ";") {
      // e.g. @import ...;
      blocks.push({ header: header.trim(), body: "" });
      i++;
      continue;
    }

    // Consume balanced { ... }
    i++; // skip '{'
    let depth = 1;
    let body = "";
    let quote: string | null = null;
    while (i < len && depth > 0) {
      const ch = css[i];
      if (quote) {
        body += ch;
        if (ch === quote && css[i - 1] !== "\\") quote = null;
      } else if (ch === '"' || ch === "'") {
        quote = ch;
        body += ch;
      } else if (ch === "{") {
        depth++;
        body += ch;
      } else if (ch === "}") {
        depth--;
        if (depth > 0) body += ch;
      } else {
        body += ch;
      }
      i++;
    }
    blocks.push({ header: header.trim(), body: body.trim() });
  }

  return blocks;
}

function classifyMediaBreakpoint(mediaHeader: string): Breakpoint | null {
  const maxMatch = mediaHeader.match(/max-width\s*:\s*(\d+(?:\.\d+)?)px/i);
  if (maxMatch) {
    const px = parseFloat(maxMatch[1]);
    if (px <= 680) return "mobile";
    if (px <= 1080) return "tablet";
    return "desktop";
  }
  const minMatch = mediaHeader.match(/min-width\s*:\s*(\d+(?:\.\d+)?)px/i);
  if (minMatch) {
    const px = parseFloat(minMatch[1]);
    if (px >= 1024) return "desktop";
    if (px >= 640) return "tablet";
  }
  return null;
}

function computeSpecificity(selector: string): number {
  const ids = (selector.match(/#[a-zA-Z0-9_-]+/g) ?? []).length;
  const classes = (selector.match(/\.[a-zA-Z0-9_-]+/g) ?? []).length;
  const attrs = (selector.match(/\[[^\]]+\]/g) ?? []).length;
  const tags = (selector.replace(/#[a-zA-Z0-9_-]+|\.[a-zA-Z0-9_-]+|\[[^\]]+\]|:[a-zA-Z0-9_-]+/g, "").match(/\b[a-zA-Z][a-zA-Z0-9-]*\b/g) ?? []).length;
  return ids * 100 + (classes + attrs) * 10 + tags;
}

function parseSingleSelector(rawSelector: string): {
  baseSelector: string;
  pseudoState: ElementState;
} {
  const trimmed = rawSelector.trim();
  const stateMatch = trimmed.match(/:(hover|active|focus)\b/i);
  if (!stateMatch) {
    return { baseSelector: trimmed, pseudoState: "default" };
  }
  const pseudoState = stateMatch[1].toLowerCase() as ElementState;
  const baseSelector = trimmed.replace(/:(hover|active|focus)\b/gi, "").trim() || "*";
  return { baseSelector, pseudoState };
}

export function parseCssText(cssText: string): ParsedCssSheet {
  const cleaned = stripCssComments(cssText);
  const rules: ParsedCssRule[] = [];
  const tokens: Record<string, string> = {};
  const preservedAtRules: string[] = [];

  const processBlocks = (blocks: Array<{ header: string; body: string }>, breakpoint: Breakpoint) => {
    for (const { header, body } of blocks) {
      if (!header) continue;
      if (!body) {
        if (header.startsWith("@import")) preservedAtRules.push(`${header};`);
        continue;
      }
      if (header.startsWith("@media")) {
        const bp = classifyMediaBreakpoint(header);
        if (bp) {
          processBlocks(splitTopLevelBlocks(body), bp);
        } else {
          preservedAtRules.push(`${header} {\n${body}\n}`);
        }
        continue;
      }
      if (header.startsWith("@")) {
        preservedAtRules.push(`${header} {\n${body}\n}`);
        continue;
      }

      const { declarations, rawDeclarations } = parseCssDeclarations(body);

      // Extract CSS custom properties from :root
      if (header.includes(":root")) {
        for (const [k, v] of Object.entries(rawDeclarations)) {
          if (k.startsWith("--")) tokens[k] = v;
        }
      }

      const selectors = header.split(",").map((s) => s.trim()).filter(Boolean);
      for (const sel of selectors) {
        const { baseSelector, pseudoState } = parseSingleSelector(sel);
        rules.push({
          selector: sel,
          baseSelector,
          pseudoState,
          breakpoint,
          declarations: { ...declarations },
          rawDeclarations,
          specificity: computeSpecificity(baseSelector),
        });
      }
    }
  };

  processBlocks(splitTopLevelBlocks(cleaned), "desktop");
  return { rules, tokens, preservedAtRules };
}
