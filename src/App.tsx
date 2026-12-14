import React, { useEffect, useState } from "react";
import { FolderGit2, Layers, PlusCircle, Sliders, Upload, X } from "lucide-react";
import { Canvas } from "./components/Canvas";
import { CodeExportModal } from "./components/CodeExportModal";
import { CollaborateModal } from "./components/CollaborateModal";
import { GitHubModal } from "./components/GitHubModal";
import { ImportModal } from "./components/ImportModal";
import { InspectorPanel } from "./components/InspectorPanel";
import { LayersPanel } from "./components/LayersPanel";
import { TopBar } from "./components/TopBar";
import { readDroppedOrPickedFiles } from "./engine/importer/fileDropReader";
import { validateTokenAndGetUser } from "./github";
import { useStudioStore } from "./store/studioStore";

export function App() {
  const mobileSheet = useStudioStore((s) => s.mobileSheet);
  const expressiveTheme = useStudioStore((s) => s.expressiveTheme);
  const setMobileSheet = useStudioStore((s) => s.setMobileSheet);
  const setGitHubModalOpen = useStudioStore((s) => s.setGitHubModalOpen);
  const setGitHubSession = useStudioStore((s) => s.setGitHubSession);
  const setImportModalOpen = useStudioStore((s) => s.setImportModalOpen);
  const setStagedImportFiles = useStudioStore((s) => s.setStagedImportFiles);
  const startOrJoinRoom = useStudioStore((s) => s.startOrJoinRoom);
  const setCollabModalOpen = useStudioStore((s) => s.setCollabModalOpen);
  const undo = useStudioStore((s) => s.undo);
  const redo = useStudioStore((s) => s.redo);

  const [globalFileDrag, setGlobalFileDrag] = useState(false);

  // Auto-join multiplayer room if ?room=... is in URL
  useEffect(() => {
    const roomParam = new URLSearchParams(window.location.search).get("room");
    if (roomParam?.trim()) {
      startOrJoinRoom(roomParam.trim()).then((joined) => {
        if (!joined) setCollabModalOpen(true);
      });
    }
  }, [startOrJoinRoom, setCollabModalOpen]);

  // Handle OAuth redirect callback (#gh_token=... or #gh_error=...)
  useEffect(() => {
    const hash = window.location.hash;
    if (!hash) return;
    const params = new URLSearchParams(hash.slice(1));
    const token = params.get("gh_token");
    const err = params.get("gh_error");
    if (token || err) {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
    if (token) {
      validateTokenAndGetUser(token)
        .then((user) => {
          setGitHubSession(token, user);
          setGitHubModalOpen(true);
        })
        .catch(() => {});
    } else if (err) {
      setGitHubModalOpen(true);
    }
  }, [setGitHubSession, setGitHubModalOpen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [undo, redo]);

  const handleGlobalDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (e.dataTransfer.types.includes("Files")) {
      e.preventDefault();
      setGlobalFileDrag(true);
    }
  };

  const handleGlobalDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();
    setGlobalFileDrag(false);
    const result = await readDroppedOrPickedFiles(e.dataTransfer);
    if (Object.keys(result.files).length > 0 || Object.keys(result.assets).length > 0) {
      setStagedImportFiles(result);
      setImportModalOpen(true);
    }
  };

  return (
    <div
      data-m3-theme={expressiveTheme}
      onDragOver={handleGlobalDragOver}
      onDragLeave={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node)) return;
        setGlobalFileDrag(false);
      }}
      onDrop={handleGlobalDrop}
      className="h-screen w-screen flex flex-col overflow-hidden m3-surface text-zinc-100 relative"
    >
      {globalFileDrag && (
        <div className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-md flex items-center justify-center p-6 pointer-events-none">
          <div className="p-8 rounded-[32px] m3-tonal border-2 border-dashed border-[var(--m3-primary)] text-center space-y-2 max-w-md shadow-2xl">
            <Upload className="w-10 h-10 mx-auto" />
            <div className="text-base font-bold text-white">
              Drop Website Files or Folder Anywhere
            </div>
            <p className="text-xs opacity-85">
              HTML, React TSX/JSX, CSS, JS, and images—WebTouch automatically detects any missing linked files.
            </p>
          </div>
        </div>
      )}

      <TopBar />

      {/* Main Floating Island Workspace */}
      <div className="flex-1 flex overflow-hidden relative p-2 gap-2.5">
        {/* Desktop Left Island: Add + Layers */}
        <aside className="hidden md:flex w-64 lg:w-72 shrink-0 rounded-[26px] m3-card flex-col overflow-hidden shadow-xl">
          <LayersPanel mode="full" />
        </aside>

        {/* Center Live Canvas Island */}
        <main className="flex-1 flex rounded-[26px] m3-card overflow-hidden pb-16 md:pb-0 shadow-xl">
          <Canvas />
        </main>

        {/* Desktop Right Island: M3 Expressive Granular Inspector */}
        <aside className="hidden md:flex w-80 lg:w-[360px] shrink-0 rounded-[26px] m3-card flex-col overflow-hidden shadow-xl">
          <InspectorPanel />
        </aside>

        {/* Mobile Bottom Sheet Drawer */}
        {mobileSheet !== "none" && (
          <div className="md:hidden fixed inset-x-2 bottom-20 top-18 z-40 flex flex-col m3-card rounded-[28px] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
              <span className="text-xs font-bold uppercase tracking-wider text-zinc-200">
                {mobileSheet === "layers"
                  ? "Layers"
                  : mobileSheet === "add"
                    ? "Add Element"
                    : "Inspector"}
              </span>
              <button
                type="button"
                aria-label="Close panel"
                onClick={() => setMobileSheet("none")}
                className="p-1.5 rounded-full bg-white/5 text-zinc-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              {mobileSheet === "layers" && <LayersPanel mode="full" />}
              {mobileSheet === "add" && <LayersPanel mode="add-only" />}
              {mobileSheet === "inspector" && <InspectorPanel />}
            </div>
          </div>
        )}

        {/* Mobile Expressive Floating Pill Dock */}
        <nav className="md:hidden fixed inset-x-3 bottom-3 h-14 z-40 rounded-full m3-elevated backdrop-blur-xl shadow-2xl grid grid-cols-4 px-2">
          <button
            type="button"
            onClick={() => setMobileSheet(mobileSheet === "add" ? "none" : "add")}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] rounded-full my-1.5 m3-spring ${
              mobileSheet === "add" ? "m3-tonal font-bold" : "text-zinc-400"
            }`}
          >
            <PlusCircle className="w-4 h-4" />
            <span>Add</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileSheet(mobileSheet === "layers" ? "none" : "layers")}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] rounded-full my-1.5 m3-spring ${
              mobileSheet === "layers" ? "m3-tonal font-bold" : "text-zinc-400"
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>Layers</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileSheet(mobileSheet === "inspector" ? "none" : "inspector")}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] rounded-full my-1.5 m3-spring ${
              mobileSheet === "inspector" ? "m3-tonal font-bold" : "text-zinc-400"
            }`}
          >
            <Sliders className="w-4 h-4" />
            <span>Inspect</span>
          </button>
          <button
            type="button"
            onClick={() => setGitHubModalOpen(true)}
            className="flex flex-col items-center justify-center gap-0.5 text-[10px] rounded-full my-1.5 text-zinc-200 font-semibold"
          >
            <FolderGit2 className="w-4 h-4" style={{ color: "var(--m3-primary)" }} />
            <span>GitHub</span>
          </button>
        </nav>
      </div>

      <GitHubModal />
      <CollaborateModal />
      <ImportModal />
      <CodeExportModal />
    </div>
  );
}

export default App;
