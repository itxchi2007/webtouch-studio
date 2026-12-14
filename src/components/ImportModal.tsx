import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  FileUp,
  FolderOpen,
  Github,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  detectMissingReferencedFiles,
  importWebsiteFromFiles,
} from "../engine";
import { readDroppedOrPickedFiles } from "../engine/importer/fileDropReader";
import {
  pullGitHubRepoByUrl,
  resolveMissingFilesFromGitHub,
} from "../github";
import { useStudioStore } from "../store/studioStore";

type ImportTab = "drop" | "github-url" | "paste";

export const ImportModal: React.FC = () => {
  const open = useStudioStore((s) => s.importModalOpen);
  const setOpen = useStudioStore((s) => s.setImportModalOpen);
  const stagedImportFiles = useStudioStore((s) => s.stagedImportFiles);
  const setStagedImportFiles = useStudioStore((s) => s.setStagedImportFiles);
  const setProject = useStudioStore((s) => s.setProject);
  const githubToken = useStudioStore((s) => s.githubToken);

  const [tab, setTab] = useState<ImportTab>("drop");
  const [files, setFiles] = useState<Record<string, string>>({});
  const [assets, setAssets] = useState<Record<string, string>>({});
  const [dragging, setDragging] = useState(false);

  const [githubUrl, setGithubUrl] = useState("");
  const [missingRepoUrl, setMissingRepoUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [pasteKind, setPasteKind] = useState<"tsx" | "html">("tsx");
  const [pastePrimary, setPastePrimary] = useState("");
  const [pasteCss, setPasteCss] = useState("");

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (stagedImportFiles) {
      setFiles((prev) => ({ ...prev, ...stagedImportFiles.files }));
      setAssets((prev) => ({ ...prev, ...stagedImportFiles.assets }));
      setTab("drop");
      setStagedImportFiles(null);
    }
  }, [stagedImportFiles, setStagedImportFiles]);

  const missingFiles = useMemo(
    () => detectMissingReferencedFiles(files, assets),
    [files, assets]
  );

  if (!open) return null;

  const mergePicked = (next: { files: Record<string, string>; assets: Record<string, string> }) => {
    setErrorMsg(null);
    setFiles((prev) => ({ ...prev, ...next.files }));
    setAssets((prev) => ({ ...prev, ...next.assets }));
    const count = Object.keys(next.files).length + Object.keys(next.assets).length;
    if (count > 0) {
      setStatusMsg(`Added ${count} file${count === 1 ? "" : "s"}.`);
    } else {
      setErrorMsg("No supported web files found (.html, .tsx, .jsx, .css, .js, .svg, images).");
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    const result = await readDroppedOrPickedFiles(e.dataTransfer);
    mergePicked(result);
  };

  const handleConvertDropped = () => {
    setErrorMsg(null);
    try {
      const hasJsx = Object.keys(files).some((p) => /\.(tsx|jsx)$/i.test(p));
      const imported = importWebsiteFromFiles(files, "Imported Website", assets);
      if (hasJsx) {
        imported.linkedGithub = {
          owner: "local",
          repo: "imported-react-app",
          branch: "main",
          detectedStack: imported.sourceKind,
          originalFiles: files,
        };
      }
      setProject(imported, true);
      setOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not convert dropped files.");
    }
  };

  const handleResolveMissingFromGitHub = async () => {
    if (!missingRepoUrl.trim() || missingFiles.length === 0) return;
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await resolveMissingFilesFromGitHub(
        missingRepoUrl,
        missingFiles,
        files,
        assets,
        githubToken || undefined
      );
      setFiles(res.files);
      setAssets(res.assets);
      setStatusMsg(
        res.resolvedPaths.length > 0
          ? `Fetched ${res.resolvedPaths.length} missing file(s) from GitHub!`
          : "No matching files found in that repository."
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not fetch missing files.");
    } finally {
      setBusy(false);
    }
  };

  const handleClonePublicGitHub = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!githubUrl.trim()) return;
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const pulled = await pullGitHubRepoByUrl(githubUrl, githubToken || undefined);
      const imported = importWebsiteFromFiles(pulled.files, pulled.repo, pulled.assets);
      imported.linkedGithub = {
        owner: pulled.owner,
        repo: pulled.repo,
        branch: pulled.branch,
        detectedStack: pulled.detectedStack,
        originalFiles: pulled.files,
      };
      setProject(imported, true);
      setOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to import GitHub repository.");
    } finally {
      setBusy(false);
    }
  };

  const handleImportPaste = () => {
    setErrorMsg(null);
    try {
      const pastedFiles: Record<string, string> =
        pasteKind === "tsx"
          ? { "src/App.tsx": pastePrimary }
          : { "index.html": pastePrimary };
      if (pasteCss.trim()) {
        pastedFiles[pasteKind === "tsx" ? "src/index.css" : "styles.css"] = pasteCss;
      }
      const imported = importWebsiteFromFiles(pastedFiles, "Imported Code");
      if (pasteKind === "tsx") {
        imported.linkedGithub = {
          owner: "local",
          repo: "pasted-react",
          branch: "main",
          detectedStack: "react-vite",
          originalFiles: pastedFiles,
        };
      }
      setProject(imported, true);
      setOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not parse pasted code.");
    }
  };

  const totalLoaded = Object.keys(files).length + Object.keys(assets).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-3 sm:p-6">
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-[28px] m3-card shadow-2xl overflow-hidden text-zinc-100">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-2xl m3-tonal">
              <FileUp className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold">Import Website or Open-Source App</h2>
              <p className="text-[11px] text-zinc-400">
                Drag files/folders from File Explorer, clone any public GitHub URL, or paste code
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close import modal"
            onClick={() => setOpen(false)}
            className="p-2 rounded-full bg-white/5 hover:bg-white/10 text-zinc-300 m3-spring"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="px-5 pt-3">
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-full bg-black/30 border border-white/10">
            <button
              type="button"
              onClick={() => setTab("drop")}
              className={`py-2 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 m3-spring ${
                tab === "drop" ? "m3-primary-btn" : "text-zinc-400 hover:text-zinc-100"
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              Drop Files / Folder
            </button>
            <button
              type="button"
              onClick={() => setTab("github-url")}
              className={`py-2 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 m3-spring ${
                tab === "github-url" ? "m3-primary-btn" : "text-zinc-400 hover:text-zinc-100"
              }`}
            >
              <Github className="w-3.5 h-3.5" />
              GitHub Repo Link
            </button>
            <button
              type="button"
              onClick={() => setTab("paste")}
              className={`py-2 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 m3-spring ${
                tab === "paste" ? "m3-primary-btn" : "text-zinc-400 hover:text-zinc-100"
              }`}
            >
              <Code2 className="w-3.5 h-3.5" />
              Paste Code
            </button>
          </div>
        </div>

        {(errorMsg || statusMsg) && (
          <div className="px-5 pt-3 space-y-1.5">
            {errorMsg && (
              <div className="px-4 py-2.5 rounded-2xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-200">
                {errorMsg}
              </div>
            )}
            {statusMsg && (
              <div className="px-4 py-2.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 text-xs text-emerald-200">
                {statusMsg}
              </div>
            )}
          </div>
        )}

        <div className="p-5 flex-1 overflow-y-auto space-y-4">
          {tab === "drop" && (
            <>
              {/* Dropzone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={handleDrop}
                className={`p-8 rounded-[26px] border-2 border-dashed text-center space-y-3 m3-spring ${
                  dragging
                    ? "border-[var(--m3-primary)] bg-[var(--m3-primary)]/10 scale-[1.01]"
                    : "border-white/15 m3-elevated"
                }`}
              >
                <div className="w-12 h-12 rounded-2xl m3-tonal mx-auto flex items-center justify-center">
                  <Upload className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">
                    Drag & Drop HTML, TSX/JSX, CSS, JS, or an Entire Folder
                  </h3>
                  <p className="text-xs text-zinc-400 mt-1">
                    Drop directly from Windows File Explorer—if linked CSS/components are missing, WebTouch detects them automatically.
                  </p>
                </div>

                <div className="flex items-center justify-center gap-2 pt-1 flex-wrap">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full m3-tonal text-xs font-semibold"
                  >
                    <FileUp className="w-3.5 h-3.5" />
                    Choose Files
                  </button>
                  <button
                    type="button"
                    onClick={() => folderInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full m3-elevated hover:brightness-125 text-xs font-semibold"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    Choose Folder
                  </button>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".html,.htm,.css,.scss,.js,.jsx,.ts,.tsx,.json,.svg,.png,.jpg,.jpeg,.webp"
                  className="hidden"
                  onChange={async (e) => {
                    if (e.target.files) mergePicked(await readDroppedOrPickedFiles(e.target.files));
                    e.target.value = "";
                  }}
                />
                <input
                  ref={folderInputRef}
                  type="file"
                  multiple
                  webkitdirectory=""
                  className="hidden"
                  onChange={async (e) => {
                    if (e.target.files) mergePicked(await readDroppedOrPickedFiles(e.target.files));
                    e.target.value = "";
                  }}
                />
              </div>

              {/* Loaded Files + Missing File Smart Resolver */}
              {totalLoaded > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-zinc-200 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      Loaded {totalLoaded} file{totalLoaded === 1 ? "" : "s"}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setFiles({});
                        setAssets({});
                        setStatusMsg(null);
                      }}
                      className="inline-flex items-center gap-1 text-xs text-rose-300 hover:underline"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Clear
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto p-3 rounded-2xl bg-black/25 border border-white/10">
                    {[...Object.keys(files), ...Object.keys(assets)].map((p) => (
                      <span
                        key={p}
                        className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-[11px] font-mono text-zinc-300"
                      >
                        {p}
                      </span>
                    ))}
                  </div>

                  {missingFiles.length > 0 && (
                    <div className="p-4 rounded-2xl bg-amber-500/12 border border-amber-500/35 space-y-2.5">
                      <div className="flex items-center gap-2 text-xs font-bold text-amber-200">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        Missing Referenced Files Detected ({missingFiles.length})
                      </div>
                      <p className="text-[11px] text-amber-100/80">
                        These files are linked by your dropped code. Drop them above, or paste the GitHub repo link to auto-fetch them:
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {missingFiles.map((m) => (
                          <span
                            key={m}
                            className="px-2 py-0.5 rounded-full bg-amber-500/20 text-[10px] font-mono text-amber-200"
                          >
                            {m}
                          </span>
                        ))}
                      </div>
                      <div className="flex gap-2 pt-1">
                        <input
                          type="text"
                          value={missingRepoUrl}
                          onChange={(e) => setMissingRepoUrl(e.target.value)}
                          placeholder="https://github.com/owner/repo (to auto-find missing files)"
                          className="flex-1 px-3 py-1.5 rounded-full bg-black/35 border border-amber-500/30 text-xs"
                        />
                        <button
                          type="button"
                          disabled={busy || !missingRepoUrl.trim()}
                          onClick={handleResolveMissingFromGitHub}
                          className="px-4 py-1.5 rounded-full bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-zinc-950 text-xs font-bold flex items-center gap-1.5 shrink-0"
                        >
                          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Github className="w-3.5 h-3.5" />}
                          Fetch Missing
                        </button>
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleConvertDropped}
                    className="w-full py-3 rounded-full m3-primary-btn text-xs flex items-center justify-center gap-2"
                  >
                    <Sparkles className="w-4 h-4" />
                    Open in WebTouch Studio
                  </button>
                </div>
              )}
            </>
          )}

          {tab === "github-url" && (
            <form onSubmit={handleClonePublicGitHub} className="p-5 rounded-[26px] m3-elevated space-y-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl m3-tonal">
                  <Github className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">
                    Clone & Fork Any GitHub Web App by Link
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Works on public open-source React, Vite, Next.js, or HTML repos—even before signing in!
                  </p>
                </div>
              </div>

              <input
                type="text"
                required
                value={githubUrl}
                onChange={(e) => setGithubUrl(e.target.value)}
                placeholder="https://github.com/owner/repo  or  owner/repo"
                className="w-full px-4 py-3 rounded-full bg-black/35 border border-white/15 focus:border-[var(--m3-primary)] focus:outline-none text-xs font-mono text-white"
              />

              <button
                type="submit"
                disabled={busy || !githubUrl.trim()}
                className="w-full py-3 rounded-full m3-primary-btn text-xs flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Github className="w-4 h-4" />}
                Import Repository into Studio
              </button>
            </form>
          )}

          {tab === "paste" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <p className="text-xs text-zinc-400">
                  Paste React TSX/JSX or static HTML + CSS below to convert it into editable layers.
                </p>
                <div className="flex p-0.5 rounded-full bg-black/30 border border-white/10 text-xs">
                  <button
                    type="button"
                    onClick={() => setPasteKind("tsx")}
                    className={`px-3 py-1 rounded-full font-semibold ${pasteKind === "tsx" ? "m3-tonal" : "text-zinc-400"}`}
                  >
                    React / Next.js TSX
                  </button>
                  <button
                    type="button"
                    onClick={() => setPasteKind("html")}
                    className={`px-3 py-1 rounded-full font-semibold ${pasteKind === "html" ? "m3-tonal" : "text-zinc-400"}`}
                  >
                    HTML / CSS
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">
                    {pasteKind === "tsx" ? "Component (src/App.tsx)" : "HTML (index.html)"}
                  </label>
                  <textarea
                    rows={11}
                    value={pastePrimary}
                    onChange={(e) => setPastePrimary(e.target.value)}
                    placeholder={
                      pasteKind === "tsx"
                        ? "export default function App() {\n  return <section className='p-8'><h1>Hello</h1><button>Launch</button></section>;\n}"
                        : "<section class='p-8'><h1>Hello</h1><button>Click me</button></section>"
                    }
                    className="w-full p-3 rounded-2xl bg-black/35 border border-white/10 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">
                    CSS (optional)
                  </label>
                  <textarea
                    rows={11}
                    value={pasteCss}
                    onChange={(e) => setPasteCss(e.target.value)}
                    placeholder=".hero { background: #111827; }"
                    className="w-full p-3 rounded-2xl bg-black/35 border border-white/10 text-xs font-mono"
                  />
                </div>
              </div>
              <button
                type="button"
                disabled={!pastePrimary.trim()}
                onClick={handleImportPaste}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full m3-primary-btn disabled:opacity-50 text-xs"
              >
                <FileUp className="w-4 h-4" />
                Convert to Visual Studio
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
