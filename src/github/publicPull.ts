import { detectMissingReferencedFiles } from "../engine/importer/missingFiles";
import { pullRepoWebsite } from "./sync";
import type { DetectedStack, RepoFileMap } from "./types";

export interface ParsedGitHubUrl {
  owner: string;
  repo: string;
  branch?: string;
  subPath?: string;
}

export function parseGitHubRepoUrl(input: string): ParsedGitHubUrl | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // Support shorthand "owner/repo"
  const shortMatch = trimmed.match(/^([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+?)(?:\.git)?$/);
  if (shortMatch) {
    return { owner: shortMatch[1], repo: shortMatch[2] };
  }

  try {
    const url = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
    if (!/github\.com$/i.test(url.hostname)) return null;
    const parts = url.pathname.replace(/^\/+|\/+$/g, "").split("/");
    if (parts.length < 2) return null;
    const owner = parts[0];
    const repo = parts[1].replace(/\.git$/i, "");
    if ((parts[2] === "tree" || parts[2] === "blob") && parts[3]) {
      return {
        owner,
        repo,
        branch: parts[3],
        subPath: parts.slice(4).join("/") || undefined,
      };
    }
    return { owner, repo };
  } catch {
    return null;
  }
}

const SOURCE_EXTS = new Set([
  "html", "htm", "css", "scss", "js", "jsx", "ts", "tsx", "mjs", "cjs", "json", "svg", "md",
]);
const IMG_MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  ico: "image/x-icon",
};
const IGNORE_DIRS = new Set(["node_modules", ".git", ".next", "dist", "build", "coverage", ".turbo"]);

function isIgnored(path: string): boolean {
  return path.split("/").some((seg) => IGNORE_DIRS.has(seg));
}

function getExt(path: string): string {
  return path.includes(".") ? path.slice(path.lastIndexOf(".") + 1).toLowerCase() : "";
}

function detectPublicStack(files: RepoFileMap): DetectedStack {
  if (Object.keys(files).some((p) => p === "studio.json" || p.endsWith("/studio.json"))) return "webtouch";
  const pkgText = files["package.json"];
  if (pkgText) {
    try {
      const pkg = JSON.parse(pkgText) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
      const deps = { ...pkg.dependencies, ...pkg.devDependencies };
      if (deps.next) return "nextjs";
      if (deps.react) return "react-vite";
    } catch { /* ignore */ }
  }
  if (Object.keys(files).some((p) => /\.(tsx|jsx)$/i.test(p))) return "react-vite";
  const html = Object.entries(files).filter(([p]) => /\.html?$/i.test(p)).map(([, v]) => v).join("\n");
  if (/tailwindcss|cdn\.tailwindcss\.com/i.test(html)) return "tailwind-html";
  if (Object.keys(files).some((p) => /\.html?$/i.test(p))) return "static-html";
  return "unknown";
}

interface TreeItem {
  path: string;
  type: string;
  size?: number;
}

async function fetchPublicTree(
  owner: string,
  repo: string,
  branchOverride?: string,
  token?: string
): Promise<{ branch: string; tree: TreeItem[] }> {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  let branch = branchOverride;
  if (!branch) {
    const repoRes = await fetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`, { headers });
    if (!repoRes.ok) {
      throw new Error(
        repoRes.status === 404
          ? "Repository not found (if it is private, please sign in with GitHub first)."
          : `GitHub API error (${repoRes.status}).`
      );
    }
    const repoJson = (await repoRes.json()) as { default_branch?: string };
    branch = repoJson.default_branch || "main";
  }

  const treeRes = await fetch(
    `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
    { headers }
  );
  if (!treeRes.ok) {
    throw new Error(`Could not list repository files (${treeRes.status}).`);
  }
  const treeJson = (await treeRes.json()) as { tree: TreeItem[] };
  return { branch, tree: treeJson.tree ?? [] };
}

async function fetchRawFileText(
  owner: string,
  repo: string,
  branch: string,
  filePath: string
): Promise<string | null> {
  const url = `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(branch)}/${filePath}`;
  const res = await fetch(url);
  if (!res.ok) return null;
  return res.text();
}

async function fetchRawAssetDataUrl(
  owner: string,
  repo: string,
  branch: string,
  filePath: string
): Promise<string | null> {
  const url = `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(branch)}/${filePath}`;
  const res = await fetch(url);
  if (!res.ok) return null;
  const buf = await res.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  const mime = IMG_MIME[getExt(filePath)] ?? "application/octet-stream";
  return `data:${mime};base64,${btoa(binary)}`;
}

/**
 * Pulls any public GitHub repository by URL/slug (or private repo if `token` is provided).
 * Great for forking & editing open-source web apps without forcing sign-in first!
 */
export async function pullGitHubRepoByUrl(
  urlOrSlug: string,
  token?: string
): Promise<{
  owner: string;
  repo: string;
  branch: string;
  files: RepoFileMap;
  assets: Record<string, string>;
  detectedStack: DetectedStack;
}> {
  const parsed = parseGitHubRepoUrl(urlOrSlug);
  if (!parsed) {
    throw new Error("Enter a valid GitHub link (e.g. https://github.com/owner/repo).");
  }

  const { branch, tree } = await fetchPublicTree(parsed.owner, parsed.repo, parsed.branch, token);

  if (token) {
    const res = await pullRepoWebsite(token, parsed.owner, parsed.repo, branch);
    return {
      owner: parsed.owner,
      repo: parsed.repo,
      branch,
      files: res.files,
      assets: res.assets ?? {},
      detectedStack: res.detectedStack,
    };
  }

  const sourceEntries = tree
    .filter((t) => t.type === "blob" && !isIgnored(t.path) && SOURCE_EXTS.has(getExt(t.path)) && (t.size ?? 0) <= 524_288)
    .filter((t) => !parsed.subPath || t.path.startsWith(parsed.subPath) || t.path === "package.json")
    .slice(0, 80);

  const assetEntries = tree
    .filter((t) => t.type === "blob" && !isIgnored(t.path) && Boolean(IMG_MIME[getExt(t.path)]) && (t.size ?? 0) <= 524_288)
    .slice(0, 25);

  const files: RepoFileMap = {};
  await Promise.all(
    sourceEntries.map(async (entry) => {
      const text = await fetchRawFileText(parsed.owner, parsed.repo, branch, entry.path);
      if (text !== null) files[entry.path] = text;
    })
  );

  const assets: Record<string, string> = {};
  await Promise.all(
    assetEntries.map(async (entry) => {
      const dataUrl = await fetchRawAssetDataUrl(parsed.owner, parsed.repo, branch, entry.path);
      if (dataUrl) assets[entry.path] = dataUrl;
    })
  );

  return {
    owner: parsed.owner,
    repo: parsed.repo,
    branch,
    files,
    assets,
    detectedStack: detectPublicStack(files),
  };
}

/**
 * Searches a GitHub repository tree for missing referenced files (e.g. CSS, child components, images)
 * when a user drags partial files from File Explorer, and fetches them automatically.
 */
export async function resolveMissingFilesFromGitHub(
  urlOrSlug: string,
  missingPaths: string[],
  existingFiles: RepoFileMap,
  existingAssets: Record<string, string> = {},
  token?: string
): Promise<{
  files: RepoFileMap;
  assets: Record<string, string>;
  resolvedPaths: string[];
  stillMissing: string[];
}> {
  const parsed = parseGitHubRepoUrl(urlOrSlug);
  if (!parsed) {
    throw new Error("Invalid GitHub repository URL.");
  }

  const { branch, tree } = await fetchPublicTree(parsed.owner, parsed.repo, parsed.branch, token);
  const blobPaths = tree.filter((t) => t.type === "blob" && !isIgnored(t.path)).map((t) => t.path);

  const nextFiles: RepoFileMap = { ...existingFiles };
  const nextAssets: Record<string, string> = { ...existingAssets };
  const resolvedPaths: string[] = [];

  const findMatchInTree = (missing: string): string | undefined => {
    const clean = missing.replace(/^\.\//, "").replace(/^\/+/, "");
    const exts = ["", ".tsx", ".ts", ".jsx", ".js", ".css", ".scss", "/index.tsx", "/index.ts", "/index.jsx", "/index.js"];
    for (const ext of exts) {
      const target = `${clean}${ext}`;
      const exact = blobPaths.find((p) => p === target || p === `src/${target}` || p === `public/${target}`);
      if (exact) return exact;
      const suffix = blobPaths.find((p) => p.endsWith(`/${target}`));
      if (suffix) return suffix;
    }
    const base = clean.split("/").pop() ?? clean;
    return blobPaths.find((p) => (p.split("/").pop() ?? "").replace(/\.(tsx|ts|jsx|js)$/, "") === base);
  };

  for (const m of missingPaths) {
    const matchedPath = findMatchInTree(m);
    if (!matchedPath) continue;
    if (IMG_MIME[getExt(matchedPath)]) {
      const dataUrl = await fetchRawAssetDataUrl(parsed.owner, parsed.repo, branch, matchedPath);
      if (dataUrl) {
        nextAssets[matchedPath] = dataUrl;
        resolvedPaths.push(matchedPath);
      }
    } else if (SOURCE_EXTS.has(getExt(matchedPath))) {
      const text = await fetchRawFileText(parsed.owner, parsed.repo, branch, matchedPath);
      if (text !== null) {
        nextFiles[matchedPath] = text;
        resolvedPaths.push(matchedPath);
      }
    }
  }

  const stillMissing = detectMissingReferencedFiles(nextFiles, nextAssets);
  return {
    files: nextFiles,
    assets: nextAssets,
    resolvedPaths,
    stillMissing,
  };
}
