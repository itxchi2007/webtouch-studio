import type { StudioNode, StudioProject } from "../types";
import { generateProjectCss, type AnimationBindingCssHook } from "./studioToCss";

interface TextPatch {
  start: number;
  end: number;
  replacement: string;
}

function collectNodes(node: StudioNode, out: StudioNode[]): void {
  out.push(node);
  for (const ch of node.children) collectNodes(ch, out);
}

function applyPatches(source: string, patches: TextPatch[]): string {
  // Sort descending by start offset so earlier offsets stay valid
  const sorted = [...patches].sort((a, b) => b.start - a.start);
  let result = source;
  let lastAppliedStart = Infinity;

  for (const p of sorted) {
    if (p.end > lastAppliedStart) continue; // skip overlapping safety guard
    result = result.slice(0, p.start) + p.replacement + result.slice(p.end);
    lastAppliedStart = p.start;
  }
  return result;
}

function findCssImportTarget(files: Record<string, string>): {
  entryPath: string | null;
  cssPath: string;
  importStatement: string;
} {
  const candidates = [
    "src/main.tsx",
    "src/main.jsx",
    "src/index.tsx",
    "src/index.jsx",
    "src/app/layout.tsx",
    "app/layout.tsx",
    "src/pages/_app.tsx",
    "pages/_app.tsx",
    "src/App.tsx",
    "src/App.jsx",
  ];
  const entryPath = candidates.find((c) => Boolean(files[c])) ?? null;
  if (!entryPath) {
    return {
      entryPath: null,
      cssPath: "webtouch-overrides.css",
      importStatement: 'import "./webtouch-overrides.css";',
    };
  }
  const dir = entryPath.includes("/") ? entryPath.slice(0, entryPath.lastIndexOf("/") + 1) : "";
  return {
    entryPath,
    cssPath: `${dir}webtouch-overrides.css`,
    importStatement: 'import "./webtouch-overrides.css";',
  };
}

/**
 * Surgically patches original React / Vite / Next.js `.tsx` / `.jsx` files with
 * `wt-node-<id>` hooks and edited static text, generates `webtouch-overrides.css`,
 * and auto-wires the stylesheet import without breaking hooks, types, or expressions.
 */
export function exportPatchedReactRepo(
  project: StudioProject,
  originalFiles: Record<string, string>,
  options?: {
    animationKeyframesCss?: string;
    animationBindingCss?: AnimationBindingCssHook;
  }
): Record<string, string> {
  const filesToWrite: Record<string, string> = {};
  const allNodes: StudioNode[] = [];
  for (const page of project.pages) collectNodes(page.root, allNodes);

  // Group nodes by TSX file
  const byFile = new Map<string, StudioNode[]>();
  for (const node of allNodes) {
    const filePath = node.sourceMeta?.tsxMeta?.filePath;
    if (!filePath || !originalFiles[filePath]) continue;
    const list = byFile.get(filePath) ?? [];
    list.push(node);
    byFile.set(filePath, list);
  }

  for (const [filePath, nodes] of byFile.entries()) {
    const source = originalFiles[filePath];
    const patches: TextPatch[] = [];

    for (const node of nodes) {
      const meta = node.sourceMeta?.tsxMeta;
      if (!meta) continue;
      const wtClass = `wt-node-${node.id}`;

      // 1. Ensure wt-node-<id> is attached to className
      if (meta.classAttrStart !== undefined && meta.classAttrEnd !== undefined && meta.originalClassAttrRaw) {
        if (!meta.originalClassAttrRaw.includes(wtClass)) {
          if (meta.classAttrKind === "string") {
            const inner = meta.originalClassAttrRaw.slice(1, -1);
            const quote = meta.originalClassAttrRaw[0];
            patches.push({
              start: meta.classAttrStart,
              end: meta.classAttrEnd,
              replacement: `${quote}${inner ? `${inner} ` : ""}${wtClass}${quote}`,
            });
          } else if (meta.classAttrKind === "expr" && meta.originalClassAttrRaw.startsWith("{") && meta.originalClassAttrRaw.endsWith("}")) {
            const innerExpr = meta.originalClassAttrRaw.slice(1, -1).trim();
            patches.push({
              start: meta.classAttrStart,
              end: meta.classAttrEnd,
              replacement: `{\`\${(${innerExpr}) || ""} ${wtClass}\`}`,
            });
          }
        }
      } else if (meta.openingTagInsertPos > 0) {
        patches.push({
          start: meta.openingTagInsertPos,
          end: meta.openingTagInsertPos,
          replacement: ` className="${wtClass}"`,
        });
      }

      // 2. Patch edited static JSX text if changed by user
      if (
        !meta.isDynamicText &&
        meta.textStart !== undefined &&
        meta.textEnd !== undefined &&
        node.textContent !== undefined &&
        node.textContent !== meta.originalText
      ) {
        const jsxTextReplacement = node.textContent.includes("\n")
          ? node.textContent
              .split(/\r?\n/)
              .map((line) => line)
              .join("<br />")
          : node.textContent;
        patches.push({
          start: meta.textStart,
          end: meta.textEnd,
          replacement: jsxTextReplacement,
        });
      }
    }

    if (patches.length > 0) {
      filesToWrite[filePath] = applyPatches(source, patches);
    }
  }

  // Generate high-specificity override CSS so WebTouch edits win over Tailwind/CSS
  const baseCss = generateProjectCss(project, {
    animationKeyframesCss: options?.animationKeyframesCss,
    animationBindingCss: options?.animationBindingCss,
  });
  const boostedCss = baseCss.replace(/\.wt-node-([a-zA-Z0-9_-]+)/g, ".wt-node-$1.wt-node-$1");

  const { entryPath, cssPath, importStatement } = findCssImportTarget(originalFiles);
  filesToWrite[cssPath] = `/* WebTouch Studio Visual Overrides */\n${boostedCss}\n`;

  if (entryPath) {
    const entrySource = filesToWrite[entryPath] ?? originalFiles[entryPath];
    if (!entrySource.includes("webtouch-overrides.css")) {
      const useClientMatch = entrySource.match(/^(['"]use client['"];?\s*\n)/);
      if (useClientMatch) {
        filesToWrite[entryPath] = entrySource.replace(
          useClientMatch[1],
          `${useClientMatch[1]}${importStatement}\n`
        );
      } else {
        filesToWrite[entryPath] = `${importStatement}\n${entrySource}`;
      }
    }
  }

  const cleanProject: StudioProject = {
    ...project,
    assets: undefined,
    linkedGithub: project.linkedGithub
      ? { ...project.linkedGithub, originalFiles: undefined }
      : undefined,
  };
  filesToWrite["studio.json"] = JSON.stringify(cleanProject, null, 2);

  return filesToWrite;
}
