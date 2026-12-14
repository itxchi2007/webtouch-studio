import { parse } from "@babel/parser";
import {
  createEmptyResponsiveStyles,
  type Breakpoint,
  type NodeType,
  type ResponsiveStateStyles,
  type StudioNode,
  type StudioPage,
  type StudioProject,
  type StyleProps,
} from "../types";
import { parseCssText, type ParsedCssRule } from "./cssParser";
import { applyClassHints } from "./tailwindHints";

interface BabelNode {
  type: string;
  start?: number | null;
  end?: number | null;
  [key: string]: unknown;
}

let tsxIdCounter = 1;
function nextTsxId(prefix = "jsx"): string {
  tsxIdCounter += 1;
  return `${prefix}-${tsxIdCounter.toString(36)}`;
}

function getJsxTagName(nameNode: BabelNode | undefined): string {
  if (!nameNode) return "div";
  if (nameNode.type === "JSXIdentifier") return String(nameNode.name ?? "div");
  if (nameNode.type === "JSXMemberExpression") {
    return `${getJsxTagName(nameNode.object as BabelNode)}.${String((nameNode.property as BabelNode)?.name ?? "div")}`;
  }
  if (nameNode.type === "JSXNamespacedName") {
    return `${String((nameNode.namespace as BabelNode)?.name)}:${String((nameNode.name as BabelNode)?.name)}`;
  }
  return "div";
}

function mapJsxTagToPreviewHtmlTag(jsxTag: string): string {
  const lower = jsxTag.toLowerCase();
  if (jsxTag === "Link" || lower.endsWith(".link")) return "a";
  if (jsxTag === "Image" || lower.endsWith(".image")) return "img";
  if (jsxTag.startsWith("motion.")) return jsxTag.slice(7).toLowerCase() || "div";
  if (/^(div|section|header|footer|main|nav|article|aside|button|a|p|span|h1|h2|h3|h4|h5|h6|img|svg|hr|ul|ol|li|form|label)$/i.test(jsxTag)) {
    return lower;
  }
  if (/button|btn/i.test(jsxTag)) return "button";
  if (/title|heading/i.test(jsxTag)) return "h2";
  if (/text/i.test(jsxTag)) return "p";
  return "div";
}

function inferJsxNodeType(jsxTag: string, htmlTag: string, classStr: string): NodeType {
  const cls = classStr.toLowerCase();
  if (htmlTag === "section" || htmlTag === "header" || htmlTag === "footer" || htmlTag === "main" || htmlTag === "nav") {
    return "section";
  }
  if (htmlTag === "button" || (htmlTag === "a" && /\b(btn|button|cta|pill)\b/.test(cls))) return "button";
  if (/^h[1-6]$/.test(htmlTag)) return "heading";
  if (htmlTag === "p" || htmlTag === "span" || htmlTag === "a" || htmlTag === "label") return "text";
  if (htmlTag === "img") return "image";
  if (htmlTag === "svg") return "svg";
  if (htmlTag === "hr") return "divider";
  if (/\bgrid\b/.test(cls)) return "grid";
  if (/\b(tile|widget|bento)\b/.test(cls) || /tile|widget/i.test(jsxTag)) return "tile";
  if (/\b(card|panel)\b/.test(cls) || /card/i.test(jsxTag)) return "card";
  return "container";
}

function extractStaticStringsFromExpr(expr: BabelNode | undefined): string {
  if (!expr) return "";
  if (expr.type === "StringLiteral") return String(expr.value ?? "");
  if (expr.type === "TemplateLiteral") {
    return ((expr.quasis as BabelNode[]) ?? [])
      .map((q) => String((q.value as { raw?: string })?.raw ?? ""))
      .join(" ");
  }
  if (expr.type === "CallExpression") {
    return ((expr.arguments as BabelNode[]) ?? [])
      .map((arg) => extractStaticStringsFromExpr(arg))
      .filter(Boolean)
      .join(" ");
  }
  if (expr.type === "ConditionalExpression") {
    return [
      extractStaticStringsFromExpr(expr.consequent as BabelNode),
      extractStaticStringsFromExpr(expr.alternate as BabelNode),
    ]
      .filter(Boolean)
      .join(" ");
  }
  if (expr.type === "LogicalExpression") {
    return extractStaticStringsFromExpr(expr.right as BabelNode);
  }
  if (expr.type === "ArrayExpression") {
    return ((expr.elements as BabelNode[]) ?? [])
      .map((el) => extractStaticStringsFromExpr(el))
      .filter(Boolean)
      .join(" ");
  }
  return "";
}

function extractStyleObject(expr: BabelNode | undefined): Partial<StyleProps> {
  const out: Partial<StyleProps> = {};
  if (!expr || expr.type !== "ObjectExpression") return out;
  for (const prop of (expr.properties as BabelNode[]) ?? []) {
    if (prop.type !== "ObjectProperty") continue;
    const keyNode = prop.key as BabelNode;
    const key = keyNode.type === "Identifier" ? String(keyNode.name) : keyNode.type === "StringLiteral" ? String(keyNode.value) : "";
    if (!key) continue;
    const valNode = prop.value as BabelNode;
    if (valNode.type === "StringLiteral") {
      (out as Record<string, string>)[key] = String(valNode.value ?? "");
    } else if (valNode.type === "NumericLiteral") {
      const n = Number(valNode.value);
      const unitless = new Set(["opacity", "fontWeight", "lineHeight", "zIndex", "flexGrow"]);
      (out as Record<string, string>)[key] = unitless.has(key) ? String(n) : `${n}px`;
    }
  }
  return out;
}

function resolveAssetUrl(src: string, assets: Record<string, string>): string {
  if (!src || /^(https?:|data:|blob:)/i.test(src)) return src;
  const clean = src.replace(/^\.\//, "").replace(/^\//, "");
  if (assets[clean]) return assets[clean];
  const publicMatch = assets[`public/${clean}`];
  if (publicMatch) return publicMatch;
  const suffixMatch = Object.entries(assets).find(([k]) => k.endsWith(`/${clean}`) || k === clean);
  return suffixMatch ? suffixMatch[1] : src;
}

function findNestedJsxElements(node: unknown, out: BabelNode[]): void {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const item of node) findNestedJsxElements(item, out);
    return;
  }
  const b = node as BabelNode;
  if (b.type === "JSXElement" || b.type === "JSXFragment") {
    out.push(b);
    return;
  }
  for (const [k, v] of Object.entries(b)) {
    if (k === "loc" || k === "extra") continue;
    if (v && typeof v === "object") findNestedJsxElements(v, out);
  }
}

function matchCssRulesForClass(
  tagName: string,
  classList: string[],
  idAttr: string | undefined,
  rules: ParsedCssRule[],
  styles: ResponsiveStateStyles
): void {
  const clsSet = new Set(classList);
  const matching = rules
    .filter((r) => {
      const sel = r.baseSelector.trim();
      if (sel === tagName) return true;
      if (idAttr && sel === `#${idAttr}`) return true;
      if (sel.startsWith(".") && !sel.includes(" ") && clsSet.has(sel.slice(1))) return true;
      return false;
    })
    .sort((a, b) => a.specificity - b.specificity);

  for (const r of matching) {
    const bucket = (styles[r.breakpoint][r.pseudoState] ??= {});
    Object.assign(bucket, r.declarations);
  }
}

function convertJsxElementToStudioNode(
  jsxNode: BabelNode,
  filePath: string,
  code: string,
  rules: ParsedCssRule[],
  assets: Record<string, string>
): StudioNode | null {
  if (jsxNode.type === "JSXFragment") {
    const children: StudioNode[] = [];
    for (const ch of (jsxNode.children as BabelNode[]) ?? []) {
      if (ch.type === "JSXElement" || ch.type === "JSXFragment") {
        const sub = convertJsxElementToStudioNode(ch, filePath, code, rules, assets);
        if (sub) children.push(sub);
      } else if (ch.type === "JSXExpressionContainer") {
        const nested: BabelNode[] = [];
        findNestedJsxElements(ch.expression, nested);
        for (const n of nested) {
          const sub = convertJsxElementToStudioNode(n, filePath, code, rules, assets);
          if (sub) children.push(sub);
        }
      }
    }
    return {
      id: nextTsxId("frag"),
      name: "Fragment Group",
      type: "container",
      tagName: "div",
      children,
      animations: [],
      styles: createEmptyResponsiveStyles({ display: "flex", flexDirection: "column", gap: "12px" }),
    };
  }

  const opening = jsxNode.openingElement as BabelNode;
  const jsxTag = getJsxTagName(opening.name as BabelNode);
  const htmlTag = mapJsxTagToPreviewHtmlTag(jsxTag);

  let classStr = "";
  let classAttrStart: number | undefined;
  let classAttrEnd: number | undefined;
  let classAttrKind: "string" | "expr" | undefined;
  let originalClassAttrRaw: string | undefined;
  let inlineStyleObj: Partial<StyleProps> = {};
  const attrs: Record<string, string> = {};

  for (const attr of (opening.attributes as BabelNode[]) ?? []) {
    if (attr.type !== "JSXAttribute") continue;
    const attrNameNode = attr.name as BabelNode;
    const attrName = String(attrNameNode.name ?? "");
    const valNode = attr.value as BabelNode | null;

    if (attrName === "className" || attrName === "class") {
      if (valNode && valNode.start != null && valNode.end != null) {
        classAttrStart = valNode.start;
        classAttrEnd = valNode.end;
        originalClassAttrRaw = code.slice(valNode.start, valNode.end);
      }
      if (valNode?.type === "StringLiteral") {
        classStr = String(valNode.value ?? "");
        classAttrKind = "string";
      } else if (valNode?.type === "JSXExpressionContainer") {
        classStr = extractStaticStringsFromExpr(valNode.expression as BabelNode);
        classAttrKind = "expr";
      }
    } else if (attrName === "style" && valNode?.type === "JSXExpressionContainer") {
      inlineStyleObj = extractStyleObject(valNode.expression as BabelNode);
    } else if (valNode?.type === "StringLiteral") {
      let sVal = String(valNode.value ?? "");
      if (attrName === "src") sVal = resolveAssetUrl(sVal, assets);
      attrs[attrName] = sVal;
    }
  }

  // Handle raw <svg> preview
  if (htmlTag === "svg" && jsxNode.start != null && jsxNode.end != null) {
    const openingEnd = opening.end ?? jsxNode.start;
    const closing = jsxNode.closingElement as BabelNode | undefined;
    const inner = closing?.start != null ? code.slice(openingEnd, closing.start) : "";
    const styles = createEmptyResponsiveStyles();
    const preserved = applyClassHints(classStr, styles);
    Object.assign((styles.desktop.default ??= {}), inlineStyleObj);
    return {
      id: nextTsxId("svg"),
      name: "SVG Icon",
      type: "svg",
      tagName: "svg",
      attributes: Object.keys(attrs).length > 0 ? attrs : undefined,
      children: [],
      styles,
      animations: [],
      rawHtml: inner,
      sourceMeta: {
        originalFile: filePath,
        preservedClasses: preserved,
        tsxMeta: {
          filePath,
          jsxTagName: jsxTag,
          openingTagInsertPos: (opening.name as BabelNode)?.end ?? (opening.start ?? 0) + 1 + jsxTag.length,
          classAttrStart,
          classAttrEnd,
          classAttrKind,
          originalClassAttrRaw,
        },
      },
    };
  }

  const styles: ResponsiveStateStyles = createEmptyResponsiveStyles();
  const classList = classStr.split(/\s+/).filter(Boolean);
  matchCssRulesForClass(htmlTag, classList, attrs.id, rules, styles);
  const preservedClasses = applyClassHints(classStr, styles);
  Object.assign((styles.desktop.default ??= {}), inlineStyleObj);

  const children: StudioNode[] = [];
  let textContent = "";
  let textStart: number | undefined;
  let textEnd: number | undefined;
  let isDynamicText = false;

  for (const ch of (jsxNode.children as BabelNode[]) ?? []) {
    if (ch.type === "JSXText") {
      const cleaned = String(ch.value ?? "").replace(/\s+/g, " ").trim();
      if (cleaned) {
        if (!textContent && ch.start != null && ch.end != null) {
          textStart = ch.start;
          textEnd = ch.end;
        }
        textContent = textContent ? `${textContent} ${cleaned}` : cleaned;
      }
    } else if (ch.type === "JSXElement" || ch.type === "JSXFragment") {
      const sub = convertJsxElementToStudioNode(ch, filePath, code, rules, assets);
      if (sub) children.push(sub);
    } else if (ch.type === "JSXExpressionContainer") {
      const nested: BabelNode[] = [];
      findNestedJsxElements(ch.expression, nested);
      if (nested.length > 0) {
        for (const n of nested) {
          const sub = convertJsxElementToStudioNode(n, filePath, code, rules, assets);
          if (sub) children.push(sub);
        }
      } else if (ch.start != null && ch.end != null) {
        const exprSnippet = code.slice(ch.start, ch.end).trim();
        if (exprSnippet && exprSnippet !== "{}" && !exprSnippet.startsWith("{/*")) {
          isDynamicText = true;
          textContent = textContent ? `${textContent} ${exprSnippet}` : exprSnippet;
        }
      }
    }
  }

  const nodeType = inferJsxNodeType(jsxTag, htmlTag, classStr);
  const existingWtClass = classList.find((c) => c.startsWith("wt-node-"));
  const nodeId = existingWtClass ? existingWtClass.replace("wt-node-", "") : nextTsxId(nodeType);

  const friendlyName = (() => {
    if (attrs.id) return `#${attrs.id}`;
    if (jsxTag !== htmlTag) return jsxTag;
    if (textContent && !isDynamicText && (nodeType === "button" || nodeType === "heading" || nodeType === "text")) {
      return textContent.slice(0, 22) + (textContent.length > 22 ? "…" : "");
    }
    const meaningfulCls = classList.find((c) => !c.startsWith("wt-") && !/^(flex|grid|p-|m-|text-|bg-|w-|h-)/.test(c));
    if (meaningfulCls) return meaningfulCls;
    return nodeType.charAt(0).toUpperCase() + nodeType.slice(1);
  })();

  const hiddenOn: Breakpoint[] = [];
  for (const bp of ["desktop", "tablet", "mobile"] as Breakpoint[]) {
    if (styles[bp].default?.display === "none") hiddenOn.push(bp);
  }

  return {
    id: nodeId,
    name: friendlyName,
    type: nodeType,
    tagName: htmlTag,
    textContent: textContent || undefined,
    attributes: Object.keys(attrs).length > 0 ? attrs : undefined,
    children,
    styles,
    hiddenOn: hiddenOn.length > 0 ? hiddenOn : undefined,
    animations: [],
    sourceMeta: {
      originalFile: filePath,
      preservedClasses: preservedClasses.length > 0 ? preservedClasses : undefined,
      tsxMeta: {
        filePath,
        jsxTagName: jsxTag,
        openingTagInsertPos: (opening.name as BabelNode)?.end ?? (opening.start ?? 0) + 1 + jsxTag.length,
        classAttrStart,
        classAttrEnd,
        classAttrKind,
        originalClassAttrRaw,
        textStart,
        textEnd,
        originalText: textContent || undefined,
        isDynamicText,
      },
    },
  };
}

function rankReactFile(path: string): number {
  const lower = path.toLowerCase();
  if (lower === "src/app.tsx" || lower === "src/app.jsx") return 0;
  if (lower === "app/page.tsx" || lower === "src/app/page.tsx") return 1;
  if (lower === "pages/index.tsx" || lower === "src/pages/index.tsx") return 2;
  if (lower.includes("/page.")) return 3;
  if (lower.includes("/pages/")) return 4;
  if (lower.includes("/components/")) return 5;
  return 6;
}

export function importReactRepoToStudio(
  files: Record<string, string>,
  projectName: string,
  sourceKind: "react-vite" | "nextjs",
  assets: Record<string, string> = {}
): StudioProject {
  // Parse all CSS/SCSS files in repo
  let cssBundle = "";
  for (const [path, content] of Object.entries(files)) {
    if (/\.(css|scss)$/i.test(path) && !path.includes("webtouch-overrides")) {
      cssBundle += `\n${content}`;
    }
  }
  const parsedSheet = parseCssText(cssBundle);

  // Restore studio.json overrides if present alongside React source
  let savedOverridesById = new Map<string, StudioNode>();
  const studioJsonPath = Object.keys(files).find(
    (p) => p === "studio.json" || p.endsWith("/studio.json")
  );
  if (studioJsonPath) {
    try {
      const prev = JSON.parse(files[studioJsonPath]) as StudioProject;
      const collect = (n: StudioNode) => {
        savedOverridesById.set(n.id, n);
        n.children.forEach(collect);
      };
      prev.pages?.forEach((p) => collect(p.root));
    } catch {
      // ignore malformed studio.json
    }
  }

  const jsxPaths = Object.keys(files)
    .filter((p) => /\.(tsx|jsx)$/i.test(p) && !/\.(test|spec)\.(tsx|jsx)$/i.test(p))
    .sort((a, b) => rankReactFile(a) - rankReactFile(b) || a.localeCompare(b));

  const pages: StudioPage[] = [];

  for (const filePath of jsxPaths) {
    const code = files[filePath];
    let ast: BabelNode;
    try {
      ast = parse(code, {
        sourceType: "module",
        plugins: ["typescript", "jsx", "decorators-legacy"],
        errorRecovery: true,
      }) as unknown as BabelNode;
    } catch {
      continue;
    }

    const rootJsxCandidates: BabelNode[] = [];
    findNestedJsxElements(ast, rootJsxCandidates);
    if (rootJsxCandidates.length === 0) continue;

    const childNodes: StudioNode[] = [];
    for (const jsxRoot of rootJsxCandidates) {
      const converted = convertJsxElementToStudioNode(jsxRoot, filePath, code, parsedSheet.rules, assets);
      if (converted) childNodes.push(converted);
    }
    if (childNodes.length === 0) continue;

    // Re-apply saved animations & WebTouch styles from studio.json by matching node id
    const rehydrate = (n: StudioNode): StudioNode => {
      const saved = savedOverridesById.get(n.id);
      const merged = saved
        ? {
            ...n,
            styles: saved.styles,
            animations: saved.animations,
            hiddenOn: saved.hiddenOn,
          }
        : n;
      return {
        ...merged,
        children: merged.children.map(rehydrate),
      };
    };

    const rehydratedChildren = childNodes.map(rehydrate);
    const shortName = filePath.split("/").pop()?.replace(/\.(tsx|jsx)$/i, "") || filePath;

    pages.push({
      id: nextTsxId("page"),
      name: `${shortName} (${filePath})`,
      route: `/${filePath}`,
      root: {
        id: nextTsxId("body"),
        name: `${shortName} Root`,
        type: "page",
        tagName: "div",
        children: rehydratedChildren,
        animations: [],
        styles: createEmptyResponsiveStyles({
          display: "flex",
          flexDirection: "column",
          minHeight: "100vh",
          backgroundColor: "#0f172a",
          color: "#f8fafc",
        }),
      },
    });
  }

  if (pages.length === 0) {
    throw new Error("Could not find editable JSX components in this React/Next.js repository.");
  }

  return {
    version: "1.0",
    id: nextTsxId("proj"),
    name: projectName,
    sourceKind,
    assets: Object.keys(assets).length > 0 ? assets : undefined,
    pages,
    tokens: parsedSheet.tokens,
    preservedHeadTags: [
      '<script src="https://cdn.tailwindcss.com"></script>',
    ],
  };
}
