import React from "react";
import {
  Download,
  Eye,
  FileUp,
  FolderGit2,
  Monitor,
  Pencil,
  Plus,
  Redo2,
  RotateCcw,
  Share2,
  Smartphone,
  Tablet,
  Undo2,
} from "lucide-react";
import type { Breakpoint } from "../engine";
import { useStudioStore, type ExpressiveTheme } from "../store/studioStore";

const THEME_SEEDS: { id: ExpressiveTheme; color: string; label: string }[] = [
  { id: "iris", color: "#8b93ff", label: "Iris Violet" },
  { id: "cyan", color: "#22d3ee", label: "Oceanic Cyan" },
  { id: "rose", color: "#fb7185", label: "Sakura Rose" },
  { id: "emerald", color: "#34d399", label: "Emerald Mint" },
  { id: "amber", color: "#fbbf24", label: "Amber Gold" },
];

export const TopBar: React.FC = () => {
  const project = useStudioStore((s) => s.project);
  const activePageId = useStudioStore((s) => s.activePageId);
  const breakpoint = useStudioStore((s) => s.breakpoint);
  const previewMode = useStudioStore((s) => s.previewMode);
  const historyPast = useStudioStore((s) => s.historyPast);
  const historyFuture = useStudioStore((s) => s.historyFuture);
  const expressiveTheme = useStudioStore((s) => s.expressiveTheme);

  const renameProject = useStudioStore((s) => s.renameProject);
  const selectPage = useStudioStore((s) => s.selectPage);
  const addPage = useStudioStore((s) => s.addPage);
  const setBreakpoint = useStudioStore((s) => s.setBreakpoint);
  const setPreviewMode = useStudioStore((s) => s.setPreviewMode);
  const undo = useStudioStore((s) => s.undo);
  const redo = useStudioStore((s) => s.redo);
  const resetToStarter = useStudioStore((s) => s.resetToStarter);
  const setExpressiveTheme = useStudioStore((s) => s.setExpressiveTheme);
  const setGitHubModalOpen = useStudioStore((s) => s.setGitHubModalOpen);
  const setImportModalOpen = useStudioStore((s) => s.setImportModalOpen);
  const setExportModalOpen = useStudioStore((s) => s.setExportModalOpen);
  const setCollabModalOpen = useStudioStore((s) => s.setCollabModalOpen);
  const collabStatus = useStudioStore((s) => s.collabStatus);
  const collabPeers = useStudioStore((s) => s.collabPeers);

  const handleAddPage = () => {
    const name = window.prompt("New page name (e.g. About, Pricing):", "About");
    if (name && name.trim()) addPage(name.trim());
  };

  return (
    <header className="mx-2 mt-2 px-2.5 sm:px-4 h-14 rounded-[22px] m3-card flex items-center justify-between gap-2 shrink-0 shadow-lg overflow-hidden">
      {/* Left: Brand & Page */}
      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 shrink">
        <div className="flex items-center gap-2 shrink-0">
          <img src="/icon.svg" alt="WebTouch" className="w-8 h-8 rounded-2xl shadow-md" />
          <span className="hidden xl:inline text-sm font-extrabold tracking-tight text-white">
            WebTouch
          </span>
        </div>

        <input
          type="text"
          value={project.name}
          onChange={(e) => renameProject(e.target.value)}
          className="hidden lg:block w-32 px-3 py-1.5 rounded-full bg-white/5 border border-transparent hover:border-white/10 focus:border-white/25 focus:outline-none text-xs font-semibold text-zinc-100 truncate min-w-0"
        />

        <div className="flex items-center gap-1 min-w-0">
          <select
            value={activePageId}
            onChange={(e) => selectPage(e.target.value)}
            className="px-2.5 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs font-medium text-zinc-200 max-w-[115px] sm:max-w-[145px] truncate min-w-0"
          >
            {project.pages.map((p) => (
              <option key={p.id} value={p.id} className="bg-zinc-900">
                {p.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleAddPage}
            aria-label="Add page"
            className="p-1.5 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200 m3-spring shrink-0"
            title="Add page"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Center: M3 Expressive Segmented Breakpoints & Undo/Redo */}
      <div className="flex items-center gap-1.5 shrink-0">
        <div className="flex items-center p-1 rounded-full bg-black/30 border border-white/10 gap-0.5">
          {(
            [
              { id: "desktop", icon: <Monitor className="w-3.5 h-3.5" />, label: "PC" },
              { id: "tablet", icon: <Tablet className="w-3.5 h-3.5" />, label: "Tablet" },
              { id: "mobile", icon: <Smartphone className="w-3.5 h-3.5" />, label: "Phone" },
            ] as { id: Breakpoint; icon: React.ReactNode; label: string }[]
          ).map((bp) => (
            <button
              key={bp.id}
              type="button"
              onClick={() => setBreakpoint(bp.id)}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-full text-[11px] font-semibold m3-spring ${
                breakpoint === bp.id
                  ? "m3-primary-btn shadow-md"
                  : "text-zinc-400 hover:text-zinc-100 hover:bg-white/5"
              }`}
              title={`Optimize ${bp.id} layout`}
            >
              {bp.icon}
              <span className="hidden sm:inline">{bp.label}</span>
            </button>
          ))}
        </div>

        <div className="hidden sm:flex items-center gap-1">
          <button
            type="button"
            disabled={historyPast.length === 0}
            onClick={undo}
            className="p-2 rounded-full bg-white/5 hover:bg-white/10 disabled:opacity-30 border border-white/10 text-zinc-200 m3-spring"
            title="Undo (Ctrl+Z)"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={historyFuture.length === 0}
            onClick={redo}
            className="p-2 rounded-full bg-white/5 hover:bg-white/10 disabled:opacity-30 border border-white/10 text-zinc-200 m3-spring"
            title="Redo (Ctrl+Y)"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Right: Expressive Theme Seed, Preview, Export, GitHub */}
      <div className="flex items-center gap-1.5">
        <div
          className="hidden xl:flex items-center gap-1 px-2 py-1.5 rounded-full bg-black/25 border border-white/10"
          title="Material Expressive Seed Theme"
        >
          {THEME_SEEDS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setExpressiveTheme(t.id)}
              className={`w-3.5 h-3.5 rounded-full m3-spring ${
                expressiveTheme === t.id ? "scale-125 ring-2 ring-white/80" : "opacity-65 hover:opacity-100"
              }`}
              style={{ backgroundColor: t.color }}
              title={t.label}
            />
          ))}
        </div>

        <button
          type="button"
          onClick={() => setPreviewMode(!previewMode)}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold m3-spring ${
            previewMode
              ? "bg-emerald-400 text-zinc-950 shadow-md"
              : "bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-100"
          }`}
          title="Test your website as a visitor"
        >
          {previewMode ? <Pencil className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          <span className="hidden md:inline">{previewMode ? "Edit Mode" : "Test Site"}</span>
        </button>

        <button
          type="button"
          onClick={() => setImportModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-zinc-100 m3-spring shrink-0"
          title="Import files, folder, or public GitHub repo URL"
        >
          <FileUp className="w-3.5 h-3.5" style={{ color: "var(--m3-primary)" }} />
          <span className="hidden md:inline">Import</span>
        </button>

        <button
          type="button"
          onClick={() => setExportModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-zinc-100 m3-spring shrink-0"
          title="Export clean HTML/CSS/TSX code or download ZIP"
        >
          <Download className="w-3.5 h-3.5" style={{ color: "var(--m3-tertiary)" }} />
          <span className="hidden lg:inline">Export</span>
        </button>

        <button
          type="button"
          onClick={() => setCollabModalOpen(true)}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold m3-spring shrink-0 ${
            collabStatus === "connected"
              ? "bg-emerald-400/20 border border-emerald-400/50 text-emerald-200"
              : "bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-100"
          }`}
          title="Share live multiplayer room link"
        >
          {collabStatus === "connected" ? (
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
          ) : (
            <Share2 className="w-3.5 h-3.5 shrink-0" />
          )}
          <span className="hidden sm:inline">
            {collabStatus === "connected" ? `Live · ${collabPeers.length}` : "Share"}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setGitHubModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-full m3-primary-btn text-xs shadow-md whitespace-nowrap shrink-0 max-w-[140px]"
          title="GitHub Account, Repo Manager, Pull & Push"
        >
          <FolderGit2 className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline truncate">
            {project.linkedGithub ? project.linkedGithub.repo : "GitHub"}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (window.confirm("Reset canvas to starter template?")) resetToStarter();
          }}
          className="hidden 2xl:inline-flex p-2 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-400 hover:text-zinc-100"
          title="Reset to starter template"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  );
};
