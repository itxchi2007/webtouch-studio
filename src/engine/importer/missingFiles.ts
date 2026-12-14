function normalizePath(baseFile: string, ref: string): string {
  const cleanRef = ref.split("?")[0].split("#")[0].trim();
  if (!cleanRef) return "";
  if (cleanRef.startsWith("/")) {
    return cleanRef.replace(/^\/+/, "");
  }
  const baseParts = baseFile.includes("/") ? baseFile.split("/").slice(0, -1) : [];
  for (const part of cleanRef.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") {
      baseParts.pop();
    } else {
      baseParts.push(part);
    }
  }
  return baseParts.join("/");
}

function isLocalRef(ref: string): boolean {
  const trimmed = ref.trim();
  if (!trimmed) return false;
  if (/^(https?:|\/\/|data:|blob:|mailto:|tel:|#|javascript:)/i.test(trimmed)) return false;
  return true;
}

function existsInFiles(
  candidate: string,
  allKeys: Set<string>,
  assetKeys: Set<string>
): boolean {
  if (!candidate) return true;
  if (allKeys.has(candidate) || assetKeys.has(candidate)) return true;
  if (allKeys.has(`public/${candidate}`) || assetKeys.has(`public/${candidate}`)) return true;

  // For extensionless JS/TS imports (./components/Hero -> ./components/Hero.tsx)
  const exts = [".tsx", ".ts", ".jsx", ".js", ".css", ".scss", "/index.tsx", "/index.ts", "/index.jsx", "/index.js"];
  for (const ext of exts) {
    if (allKeys.has(`${candidate}${ext}`)) return true;
  }

  // Suffix check (e.g. dragged root file referencing styles.css when file map has src/styles.css)
  const baseName = candidate.split("/").pop() ?? candidate;
  for (const k of allKeys) {
    if (k.endsWith(`/${candidate}`) || k === baseName) return true;
  }
  for (const k of assetKeys) {
    if (k.endsWith(`/${candidate}`) || k === baseName) return true;
  }
  return false;
}

/**
 * Inspects dragged/imported HTML, CSS, JS, TSX, and JSX files and returns a list of
 * referenced local files (stylesheets, scripts, child components, images) that are missing.
 */
export function detectMissingReferencedFiles(
  files: Record<string, string>,
  assets: Record<string, string> = {}
): string[] {
  const allKeys = new Set(Object.keys(files));
  const assetKeys = new Set(Object.keys(assets));
  const missing = new Set<string>();

  for (const [filePath, content] of Object.entries(files)) {
    const ext = filePath.split(".").pop()?.toLowerCase() ?? "";

    if (ext === "html" || ext === "htm") {
      const attrRegex = /\b(?:href|src)\s*=\s*["']([^"']+)["']/gi;
      let m: RegExpExecArray | null;
      while ((m = attrRegex.exec(content)) !== null) {
        const ref = m[1];
        if (!isLocalRef(ref)) continue;
        // Skip page navigation anchors like about.html only if clearly non-asset? Keep html too if missing!
        const normalized = normalizePath(filePath, ref);
        if (normalized && !existsInFiles(normalized, allKeys, assetKeys)) {
          missing.add(normalized);
        }
      }
    }

    if (ext === "css" || ext === "scss") {
      const cssRefRegex = /(?:@import\s+["']([^"']+)["']|url\(\s*["']?([^"')]+)["']?\s*\))/gi;
      let m: RegExpExecArray | null;
      while ((m = cssRefRegex.exec(content)) !== null) {
        const ref = m[1] || m[2];
        if (!ref || !isLocalRef(ref)) continue;
        const normalized = normalizePath(filePath, ref);
        if (normalized && !existsInFiles(normalized, allKeys, assetKeys)) {
          missing.add(normalized);
        }
      }
    }

    if (["js", "jsx", "ts", "tsx", "mjs"].includes(ext)) {
      const importRegex = /(?:import\s+(?:[\s\S]*?\s+from\s+)?["'](\.[^"']+)["']|require\(\s*["'](\.[^"']+)["']\s*\))/g;
      let m: RegExpExecArray | null;
      while ((m = importRegex.exec(content)) !== null) {
        const ref = m[1] || m[2];
        if (!ref || !isLocalRef(ref)) continue;
        const normalized = normalizePath(filePath, ref);
        if (normalized && !existsInFiles(normalized, allKeys, assetKeys)) {
          missing.add(normalized);
        }
      }

      const srcAttrRegex = /\bsrc\s*=\s*["']([^"']+)["']/gi;
      while ((m = srcAttrRegex.exec(content)) !== null) {
        const ref = m[1];
        if (!isLocalRef(ref)) continue;
        const normalized = normalizePath(filePath, ref);
        if (normalized && !existsInFiles(normalized, allKeys, assetKeys)) {
          missing.add(normalized);
        }
      }
    }
  }

  return Array.from(missing);
}
