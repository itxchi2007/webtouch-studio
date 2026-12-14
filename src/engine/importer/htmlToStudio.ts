import {
  createEmptyResponsiveStyles,
  type Breakpoint,
  type ElementState,
  type NodeType,
  type ResponsiveStateStyles,
  type StudioNode,
  type StudioPage,
  type StudioProject,
} from "../types";
import { parseCssDeclarations, parseCssText, type ParsedCssRule } from "./cssParser";
import { applyClassHints } from "./tailwindHints";
import { importReactRepoToStudio } from "./tsxToStudio";

interface HtmlDomNode {
  kind: "element" | "text";
  tagName?: string;
  attrs?: Record<string, string>;
  text?: string;
  rawInner?: string;
  children: HtmlDomNode[];
}

const VOID_TAGS = new Set([
  "area", "base", "br", "col", "embed", "hr", "img", "input",
  "link", "meta", "param", "source", "track", "wbr",
]);

const RAW_TEXT_TAGS = new Set(["script", "style", "textarea", "title"]);

let idCounter = 1;
function nextId(prefix = "node"): string {
  idCounter += 1;
  return `${prefix}-${idCounter.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ");
}

function parseAttributes(attrStr: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const regex = /([:@a-zA-Z0-9_.-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(attrStr)) !== null) {
    const key = match[1].toLowerCase();
    const val = match[2] ?? match[3] ?? match[4] ?? "";
    attrs[key] = decodeHtmlEntities(val);
  }
  return attrs;
}

function parseHtmlDocument(html: string): HtmlDomNode {
  const root: HtmlDomNode = { kind: "element", tagName: "document", attrs: {}, children: [] };
  const stack: HtmlDomNode[] = [root];
  let i = 0;
  const len = html.length;

  while (i < len) {
    const lt = html.indexOf("<", i);
    if (lt === -1) {
      const text = html.slice(i);
      if (text.trim()) {
        stack[stack.length - 1].children.push({ kind: "text", text: decodeHtmlEntities(text), children: [] });
      }
      break;
    }

    if (lt > i) {
      const text = html.slice(i, lt);
      if (text.trim()) {
        stack[stack.length - 1].children.push({ kind: "text", text: decodeHtmlEntities(text), children: [] });
      }
    }

    // Comments or DOCTYPE
    if (html.startsWith("<!--", lt)) {
      const end = html.indexOf("-->", lt + 4);
      i = end === -1 ? len : end + 3;
      continue;
    }
    if (html.slice(lt, lt + 9).toUpperCase() === "<!DOCTYPE") {
      const end = html.indexOf(">", lt);
      i = end === -1 ? len : end + 1;
      continue;
    }

    // Closing tag
    if (html[lt + 1] === "/") {
      const end = html.indexOf(">", lt + 2);
      if (end === -1) break;
      const closeTag = html.slice(lt + 2, end).trim().toLowerCase();
      for (let s = stack.length - 1; s > 0; s--) {
        if (stack[s].tagName === closeTag) {
          stack.length = s;
          break;
        }
      }
      i = end + 1;
      continue;
    }

    // Opening tag
    let cursor = lt + 1;
    let quote: string | null = null;
    while (cursor < len) {
      const ch = html[cursor];
      if (quote) {
        if (ch === quote) quote = null;
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === ">") {
        break;
      }
      cursor++;
    }
    if (cursor >= len) break;

    const tagContent = html.slice(lt + 1, cursor).trim();
    const selfClosing = tagContent.endsWith("/");
    const cleanContent = selfClosing ? tagContent.slice(0, -1).trim() : tagContent;
    const spaceIdx = cleanContent.search(/\s/);
    const tagName = (spaceIdx === -1 ? cleanContent : cleanContent.slice(0, spaceIdx)).toLowerCase();
    const attrStr = spaceIdx === -1 ? "" : cleanContent.slice(spaceIdx + 1);
    const attrs = parseAttributes(attrStr);

    const node: HtmlDomNode = {
      kind: "element",
      tagName,
      attrs,
      children: [],
    };
    stack[stack.length - 1].children.push(node);
    i = cursor + 1;

    if (!tagName) continue;

    // Raw text elements (<script>, <style>, etc.)
    if (RAW_TEXT_TAGS.has(tagName) && !selfClosing) {
      const closePattern = new RegExp(`</${tagName}\\s*>`, "i");
      const rest = html.slice(i);
      const match = closePattern.exec(rest);
      if (match) {
        node.rawInner = rest.slice(0, match.index);
        i += match.index + match[0].length;
      } else {
        node.rawInner = rest;
        i = len;
      }
      continue;
    }

    // Preserve SVG inner markup directly for crisp icon rendering
    if (tagName === "svg" && !selfClosing) {
      const closeIdx = html.toLowerCase().indexOf("</svg>", i);
      if (closeIdx !== -1) {
        node.rawInner = html.slice(i, closeIdx);
        i = closeIdx + 6;
        continue;
      }
    }

    if (!selfClosing && !VOID_TAGS.has(tagName)) {
      stack.push(node);
    }
  }

  return root;
}

function findElements(node: HtmlDomNode, predicate: (n: HtmlDomNode) => boolean): HtmlDomNode[] {
  const results: HtmlDomNode[] = [];
  if (node.kind === "element" && predicate(node)) results.push(node);
  for (const child of node.children) {
    results.push(...findElements(child, predicate));
  }
  return results;
}

function collectTextContent(node: HtmlDomNode): string {
  if (node.kind === "text") return node.text ?? "";
  return node.children.map(collectTextContent).join(" ").replace(/\s+/g, " ").trim();
}

function matchesSimpleSelector(el: HtmlDomNode, simple: string): boolean {
  if (simple === "*") return true;
  let rest = simple.trim();
  if (!rest) return false;

  const idMatch = rest.match(/#([a-zA-Z0-9_-]+)/);
  if (idMatch) {
    if (el.attrs?.id !== idMatch[1]) return false;
    rest = rest.replace(idMatch[0], "");
  }

  const classMatches = rest.match(/\.[a-zA-Z0-9_-]+/g) ?? [];
  if (classMatches.length > 0) {
    const elClasses = new Set((el.attrs?.class ?? "").split(/\s+/).filter(Boolean));
    for (const cm of classMatches) {
      if (!elClasses.has(cm.slice(1))) return false;
      rest = rest.replace(cm, "");
    }
  }

  rest = rest.replace(/\[[^\]]+\]/g, "").trim();
  if (rest && el.tagName !== rest.toLowerCase()) return false;

  return true;
}

function matchesSelectorChain(ancestors: HtmlDomNode[], el: HtmlDomNode, selector: string): boolean {
  const parts = selector
    .replace(/\s*>\s*/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return false;
  if (!matchesSimpleSelector(el, parts[parts.length - 1])) return false;
  if (parts.length === 1) return true;

  let ancIdx = ancestors.length - 1;
  for (let p = parts.length - 2; p >= 0; p--) {
    let matched = false;
    while (ancIdx >= 0) {
      if (matchesSimpleSelector(ancestors[ancIdx], parts[p])) {
        matched = true;
        ancIdx--;
        break;
      }
      ancIdx--;
    }
    if (!matched) return false;
  }
  return true;
}

function inferNodeType(el: HtmlDomNode, hasElementChildren: boolean): NodeType {
  const tag = el.tagName ?? "div";
  const cls = (el.attrs?.class ?? "").toLowerCase();

  if (tag === "body") return "page";
  if (tag === "section" || tag === "header" || tag === "footer" || tag === "main" || tag === "nav" || tag === "article") {
    return "section";
  }
  if (tag === "button") return "button";
  if (tag === "a" && /\b(btn|button|cta|pill|badge)\b/.test(cls)) return "button";
  if (/^h[1-6]$/.test(tag)) return "heading";
  if (tag === "p" || tag === "span" || tag === "a" || tag === "label" || tag === "strong" || tag === "em") {
    return hasElementChildren ? "container" : "text";
  }
  if (tag === "img") return "image";
  if (tag === "svg") return "svg";
  if (tag === "hr") return "divider";
  if (/\b(grid)\b/.test(cls)) return "grid";
  if (/\b(tile|widget|bento)\b/.test(cls)) return "tile";
  if (/\b(card|panel|box)\b/.test(cls)) return "card";
  return "container";
}

function inferFriendlyName(el: HtmlDomNode, nodeType: NodeType, text?: string): string {
  if (el.attrs?.id) return `#${el.attrs.id}`;
  const firstClass = (el.attrs?.class ?? "").split(/\s+/).find((c) => c && !c.startsWith("wt-"));
  if (firstClass && nodeType !== "text" && nodeType !== "heading" && nodeType !== "button") {
    return firstClass.replace(/[-_]+/g, " ").replace(/\b\w/g, (m) => m.toUpperCase());
  }
  if (text && (nodeType === "button" || nodeType === "heading" || nodeType === "text")) {
    const snippet = text.trim().slice(0, 22);
    return snippet.length < text.trim().length ? `${snippet}…` : snippet;
  }
  return nodeType.charAt(0).toUpperCase() + nodeType.slice(1);
}

function resolveRelativePath(baseHtmlPath: string, refPath: string): string {
  const cleanRef = refPath.split("?")[0].split("#")[0].replace(/^\.\//, "").replace(/^\//, "");
  if (!baseHtmlPath.includes("/")) return cleanRef;
  const dir = baseHtmlPath.slice(0, baseHtmlPath.lastIndexOf("/") + 1);
  return `${dir}${cleanRef}`;
}

function convertDomToStudioNode(
  el: HtmlDomNode,
  ancestors: HtmlDomNode[],
  rules: ParsedCssRule[],
  originalFile: string
): StudioNode {
  const elementChildren = el.children.filter(
    (c) =>
      c.kind === "element" &&
      c.tagName !== "script" &&
      c.tagName !== "style" &&
      c.tagName !== "br"
  );
  const directText = el.children
    .map((c) => {
      if (c.kind === "text") return c.text ?? "";
      if (c.kind === "element" && c.tagName === "br") return "\n";
      return "";
    })
    .join("")
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .join("\n")
    .replace(/^\n+|\n+$/g, "");

  const type = inferNodeType(el, elementChildren.length > 0);
  const styles: ResponsiveStateStyles = createEmptyResponsiveStyles();

  // 1. Apply matching stylesheet rules sorted by specificity
  const matchedRules = rules
    .filter((rule) => matchesSelectorChain(ancestors, el, rule.baseSelector))
    .sort((a, b) => a.specificity - b.specificity);

  let matchedSelector: string | undefined;
  for (const rule of matchedRules) {
    matchedSelector = rule.selector;
    const bucket = (styles[rule.breakpoint][rule.pseudoState] ??= {});
    Object.assign(bucket, rule.declarations);
  }

  // 2. Apply Tailwind/utility class hints
  const preservedClasses = applyClassHints(el.attrs?.class, styles);

  // 3. Apply inline style="" attribute (highest priority on desktop default)
  if (el.attrs?.style) {
    const { declarations } = parseCssDeclarations(el.attrs.style);
    const bucket = (styles.desktop.default ??= {});
    Object.assign(bucket, declarations);
  }

  const attributes: Record<string, string> = {};
  for (const [k, v] of Object.entries(el.attrs ?? {})) {
    if (k === "style" || k === "class") continue;
    attributes[k] = v;
  }

  const convertedChildren: StudioNode[] = [];
  for (const child of elementChildren) {
    convertedChildren.push(convertDomToStudioNode(child, [...ancestors, el], rules, originalFile));
  }

  const textContent =
    convertedChildren.length === 0
      ? directText || (type === "button" || type === "text" || type === "heading" ? collectTextContent(el) : undefined)
      : directText || undefined;

  const hiddenOn: Breakpoint[] = [];
  for (const bp of ["desktop", "tablet", "mobile"] as Breakpoint[]) {
    if (styles[bp].default?.display === "none") {
      hiddenOn.push(bp);
    }
  }

  const tagName = el.tagName === "body" ? "div" : el.tagName ?? "div";

  return {
    id: nextId(type),
    name: inferFriendlyName(el, type, textContent),
    type,
    tagName,
    textContent,
    attributes: Object.keys(attributes).length > 0 ? attributes : undefined,
    children: convertedChildren,
    styles,
    hiddenOn: hiddenOn.length > 0 ? hiddenOn : undefined,
    animations: [],
    rawHtml: el.tagName === "svg" ? el.rawInner : undefined,
    sourceMeta: {
      originalSelector: matchedSelector,
      preservedClasses: preservedClasses.length > 0 ? preservedClasses : undefined,
      originalFile,
    },
  };
}

/**
 * Converts pulled repository files into a full editable StudioProject.
 * If `studio.json` (or `webtouch.studio.json`) exists, restores it losslessly.
 */
export function importWebsiteFromFiles(
  files: Record<string, string>,
  projectName = "Imported Website",
  assets: Record<string, string> = {}
): StudioProject {
  const studioJsonPath = Object.keys(files).find(
    (p) => p === "studio.json" || p.endsWith("/studio.json") || p === "webtouch.studio.json"
  );
  if (studioJsonPath) {
    try {
      const parsed = JSON.parse(files[studioJsonPath]) as StudioProject;
      if (parsed && Array.isArray(parsed.pages) && parsed.pages.length > 0) {
        return { ...parsed, assets: Object.keys(assets).length > 0 ? assets : parsed.assets };
      }
    } catch {
      // Fall back to HTML/CSS or TSX parsing if studio.json is malformed
    }
  }

  // Detect React / Vite / Next.js repositories by .tsx/.jsx or package.json
  const hasJsx = Object.keys(files).some(
    (p) => /\.(tsx|jsx)$/i.test(p) && !/\.(test|spec)\.(tsx|jsx)$/i.test(p)
  );
  if (hasJsx) {
    const pkgText = files["package.json"] ?? "";
    const isNext = /"next"\s*:/.test(pkgText) || Object.keys(files).some((p) => /^next\.config\./i.test(p));
    return importReactRepoToStudio(files, projectName, isNext ? "nextjs" : "react-vite", assets);
  }

  const htmlPaths = Object.keys(files)
    .filter((p) => /\.html?$/i.test(p))
    .sort((a, b) => {
      if (a.toLowerCase() === "index.html") return -1;
      if (b.toLowerCase() === "index.html") return 1;
      return a.localeCompare(b);
    });

  if (htmlPaths.length === 0) {
    throw new Error("No HTML files or studio.json found in this repository.");
  }

  const allTokens: Record<string, string> = {};
  const preservedHeadTags = new Set<string>();
  const preservedScripts: string[] = [];
  const preservedAtRules: string[] = [];
  const pages: StudioPage[] = [];

  for (const htmlPath of htmlPaths) {
    const doc = parseHtmlDocument(files[htmlPath]);
    const headEl = findElements(doc, (n) => n.tagName === "head")[0];
    const bodyEl = findElements(doc, (n) => n.tagName === "body")[0] ?? doc;

    let cssBundle = "";
    const linkedCssFound = new Set<string>();

    if (headEl) {
      const titleEl = findElements(headEl, (n) => n.tagName === "title")[0];
      if (htmlPath === htmlPaths[0] && titleEl?.rawInner?.trim()) {
        projectName = decodeHtmlEntities(titleEl.rawInner.trim());
      }

      for (const link of findElements(headEl, (n) => n.tagName === "link")) {
        const rel = (link.attrs?.rel ?? "").toLowerCase();
        const href = link.attrs?.href ?? "";
        if (rel === "stylesheet" && href) {
          if (/^https?:\/\//i.test(href)) {
            preservedHeadTags.add(`<link rel="stylesheet" href="${href}" />`);
          } else {
            const resolved = resolveRelativePath(htmlPath, href);
            const matchedKey = files[resolved]
              ? resolved
              : Object.keys(files).find((k) => k.endsWith(href.replace(/^\.\//, "")));
            if (matchedKey && files[matchedKey]) {
              cssBundle += `\n${files[matchedKey]}`;
              linkedCssFound.add(matchedKey);
            }
          }
        }
      }

      for (const styleEl of findElements(headEl, (n) => n.tagName === "style")) {
        if (styleEl.rawInner) cssBundle += `\n${styleEl.rawInner}`;
      }

      for (const scriptEl of findElements(headEl, (n) => n.tagName === "script")) {
        const src = scriptEl.attrs?.src;
        if (src && /tailwindcss/i.test(src)) {
          preservedHeadTags.add(`<script src="${src}"></script>`);
        }
      }
    }

    // Also include inline <style> in body and fallback repo CSS files if no links matched
    for (const styleEl of findElements(bodyEl, (n) => n.tagName === "style")) {
      if (styleEl.rawInner) cssBundle += `\n${styleEl.rawInner}`;
    }
    if (linkedCssFound.size === 0) {
      for (const [path, content] of Object.entries(files)) {
        if (/\.css$/i.test(path)) cssBundle += `\n${content}`;
      }
    }

    // Preserve body scripts (skipping our own generated runtime marker)
    for (const scriptEl of findElements(bodyEl, (n) => n.tagName === "script")) {
      const src = scriptEl.attrs?.src;
      if (src) {
        if (/^https?:\/\//i.test(src)) {
          preservedScripts.push(`// External script: ${src}`);
        } else {
          const resolved = resolveRelativePath(htmlPath, src);
          const matchedKey = files[resolved]
            ? resolved
            : Object.keys(files).find((k) => k.endsWith(src.replace(/^\.\//, "")));
          if (matchedKey && files[matchedKey] && !files[matchedKey].includes("/* webtouch-runtime */")) {
            preservedScripts.push(files[matchedKey]);
          }
        }
      } else if (scriptEl.rawInner?.trim()) {
        preservedScripts.push(scriptEl.rawInner.trim());
      }
    }

    const parsedSheet = parseCssText(cssBundle);
    Object.assign(allTokens, parsedSheet.tokens);
    preservedAtRules.push(...parsedSheet.preservedAtRules);

    const rootNode = convertDomToStudioNode(bodyEl, [], parsedSheet.rules, htmlPath);
    rootNode.name = "Page Body";
    rootNode.type = "page";
    if (!rootNode.styles.desktop.default?.minHeight) {
      rootNode.styles.desktop.default = {
        minHeight: "100vh",
        backgroundColor: "#0f172a",
        color: "#f8fafc",
        ...rootNode.styles.desktop.default,
      };
    }

    const baseName = htmlPath.replace(/\.html?$/i, "");
    pages.push({
      id: nextId("page"),
      name: baseName === "index" ? "Home" : baseName,
      route: baseName === "index" ? "/" : `/${baseName}.html`,
      root: rootNode,
    });
  }

  return {
    version: "1.0",
    id: nextId("proj"),
    name: projectName,
    pages,
    tokens: allTokens,
    customCss: preservedAtRules.length > 0 ? preservedAtRules.join("\n\n") : undefined,
    preservedScripts: preservedScripts.length > 0 ? preservedScripts : undefined,
    preservedHeadTags: preservedHeadTags.size > 0 ? Array.from(preservedHeadTags) : undefined,
  };
}
