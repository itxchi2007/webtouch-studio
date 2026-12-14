import { githubRequest } from "./client";
import type { DetectedStack, RepoFileMap, SyncPullResult, SyncPushOptions, SyncPushResult } from "./types";

/** Files are deliberately limited to likely source/content formats and one MiB each. */
export const MAX_PULL_FILE_BYTES = 1_048_576;
export const MAX_PULL_ASSET_BYTES = 524_288;
const TEXT_EXTENSIONS = new Set([
  "html",
  "htm",
  "css",
  "scss",
  "js",
  "jsx",
  "ts",
  "tsx",
  "mjs",
  "cjs",
  "json",
  "svg",
  "md",
]);
const IMAGE_MIME_BY_EXT: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  ico: "image/x-icon",
};
const IGNORED_SEGMENTS = new Set(["node_modules", ".git", ".next", "dist", "build", "coverage", ".turbo"]);

interface GitTreeEntry { path: string; type: "blob" | "tree" | string; sha: string; size?: number }

function isIgnoredPath(path: string): boolean {
  return path.split("/").some((segment) => IGNORED_SEGMENTS.has(segment));
}

function getExtension(path: string): string {
  return path.includes(".") ? path.slice(path.lastIndexOf(".") + 1).toLowerCase() : "";
}

function shouldInclude(path: string, size?: number): boolean {
  if (isIgnoredPath(path)) return false;
  const extension = getExtension(path);
  return TEXT_EXTENSIONS.has(extension) && (size === undefined || size <= MAX_PULL_FILE_BYTES);
}

function shouldIncludeAsset(path: string, size?: number): boolean {
  if (isIgnoredPath(path)) return false;
  const extension = getExtension(path);
  return Boolean(IMAGE_MIME_BY_EXT[extension]) && (size === undefined || size <= MAX_PULL_ASSET_BYTES);
}

function decodeBase64Utf8(encoded: string): string {
  const compact = encoded.replace(/\s/g, "");
  const binary = atob(compact);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
}

function detectStack(files: RepoFileMap): DetectedStack {
  if (Object.keys(files).some((path) => path === "studio.json" || path.endsWith("/studio.json"))) return "webtouch";
  const packageText = files["package.json"];
  if (packageText) {
    try {
      const pkg = JSON.parse(packageText) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
      const deps = { ...pkg.dependencies, ...pkg.devDependencies };
      if (deps.next) return "nextjs";
      if (deps.react && (deps.vite || Object.keys(files).some((p) => /\.(tsx|jsx)$/i.test(p)))) {
        return "react-vite";
      }
    } catch { /* malformed package files do not prevent a useful stack guess */ }
  }
  if (Object.keys(files).some((p) => /^next\.config\./i.test(p))) return "nextjs";
  if (Object.keys(files).some((p) => /\.(tsx|jsx)$/i.test(p))) return "react-vite";
  const html = Object.entries(files).filter(([path]) => /\.html?$/i.test(path)).map(([, value]) => value).join("\n");
  if (/tailwindcss|cdn\.tailwindcss\.com/i.test(html)) return "tailwind-html";
  if (Object.keys(files).some((path) => /\.html?$/i.test(path))) return "static-html";
  return "unknown";
}

/** Pull supported text files from a branch, avoiding common build and dependency folders. */
export async function pullRepoWebsite(token: string, owner: string, repo: string, branch: string): Promise<SyncPullResult> {
  const base = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
  const { data: ref } = await githubRequest<{ object: { sha: string } }>(token, `${base}/git/ref/heads/${encodeURIComponent(branch).replace(/%2F/gi, "/")}`);
  const headSha = ref.object.sha;
  const { data: commit } = await githubRequest<{ tree: { sha: string } }>(token, `${base}/git/commits/${headSha}`);
  const files: RepoFileMap = {};

  // Recursive trees are efficient for normal repositories. If GitHub truncates one,
  // descend from the root and request each sub-tree individually to avoid omissions.
  const { data: rootTree } = await githubRequest<{ tree: GitTreeEntry[]; truncated?: boolean }>(token, `${base}/git/trees/${commit.tree.sha}?recursive=1`);
  let entries = rootTree.tree;
  if (rootTree.truncated) {
    entries = [];
    const visit = async (treeSha: string, prefix = ""): Promise<void> => {
      const { data } = await githubRequest<{ tree: GitTreeEntry[] }>(token, `${base}/git/trees/${treeSha}`);
      for (const entry of data.tree) {
        const path = prefix ? `${prefix}/${entry.path}` : entry.path;
        if (entry.type === "tree") {
          if (!path.split("/").some((part) => IGNORED_SEGMENTS.has(part))) await visit(entry.sha, path);
        } else entries.push({ ...entry, path });
      }
    };
    await visit(commit.tree.sha);
  }

  const blobs = entries.filter((entry) => entry.type === "blob" && shouldInclude(entry.path, entry.size));
  for (const entry of blobs) {
    const { data } = await githubRequest<{ content: string; encoding: string }>(token, `${base}/git/blobs/${entry.sha}`);
    if (data.encoding !== "base64") continue;
    if (data.content.replace(/\s/g, "").length * 0.75 > MAX_PULL_FILE_BYTES + 3) continue;
    files[entry.path] = decodeBase64Utf8(data.content);
    if (files[entry.path].includes("\0")) delete files[entry.path];
  }

  const assets: Record<string, string> = {};
  const assetBlobs = entries
    .filter((entry) => entry.type === "blob" && shouldIncludeAsset(entry.path, entry.size))
    .slice(0, 40);
  for (const entry of assetBlobs) {
    const { data } = await githubRequest<{ content: string; encoding: string }>(token, `${base}/git/blobs/${entry.sha}`);
    if (data.encoding !== "base64") continue;
    const mime = IMAGE_MIME_BY_EXT[getExtension(entry.path)] ?? "application/octet-stream";
    assets[entry.path] = `data:${mime};base64,${data.content.replace(/\s/g, "")}`;
  }

  return {
    files,
    assets: Object.keys(assets).length > 0 ? assets : undefined,
    headSha,
    hasStudioJson: Object.keys(files).some((path) => path === "studio.json" || path.endsWith("/studio.json")),
    detectedStack: detectStack(files),
  };
}

/**
 * Commit a set of writes/deletes as one Git data commit, then atomically advance
 * the branch ref. The update is deliberately non-forced to protect concurrent work.
 */
export async function pushRepoWebsite(token: string, options: SyncPushOptions): Promise<SyncPushResult> {
  const { owner, repo, branch } = options;
  const base = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
  const refName = `heads/${branch}`.split("/").map(encodeURIComponent).join("/");
  const { data: ref } = await githubRequest<{ object: { sha: string } }>(token, `${base}/git/ref/${refName}`);
  const parentSha = ref.object.sha;
  const { data: parentCommit } = await githubRequest<{ tree: { sha: string } }>(token, `${base}/git/commits/${parentSha}`);

  const changes: Array<{ path: string; mode: "100644"; type: "blob"; sha: string | null }> = [];
  for (const [path, content] of Object.entries(options.filesToWrite)) {
    const { data: blob } = await githubRequest<{ sha: string }>(token, `${base}/git/blobs`, {
      method: "POST", body: JSON.stringify({ content, encoding: "utf-8" }),
    });
    changes.push({ path, mode: "100644", type: "blob", sha: blob.sha });
  }
  for (const path of new Set(options.filesToDelete ?? [])) {
    if (Object.prototype.hasOwnProperty.call(options.filesToWrite, path)) continue;
    changes.push({ path, mode: "100644", type: "blob", sha: null });
  }
  if (changes.length === 0) throw new Error("There are no file changes to commit.");

  const { data: tree } = await githubRequest<{ sha: string }>(token, `${base}/git/trees`, {
    method: "POST", body: JSON.stringify({ base_tree: parentCommit.tree.sha, tree: changes }),
  });
  const { data: commit } = await githubRequest<{ sha: string; html_url: string }>(token, `${base}/git/commits`, {
    method: "POST", body: JSON.stringify({ message: options.commitMessage, tree: tree.sha, parents: [parentSha] }),
  });
  await githubRequest<unknown>(token, `${base}/git/refs/${refName}`, {
    method: "PATCH", body: JSON.stringify({ sha: commit.sha, force: false }),
  });
  return {
    commitSha: commit.sha,
    commitUrl: commit.html_url,
    treeSha: tree.sha,
    filesWritten: Object.keys(options.filesToWrite).length,
    filesDeleted: changes.length - Object.keys(options.filesToWrite).length,
  };
}
