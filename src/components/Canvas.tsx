import React, { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Copy, EyeOff, Loader2, Play, Radio, RefreshCw, Trash2 } from "lucide-react";
import {
  generateAllAnimationKeyframesCss,
  generateBindingCss,
} from "../animations";
import {
  exportStudioProject,
  generateCustomKeyframeCss,
  type Breakpoint,
  type ElementState,
  type StudioNode,
  type StyleProps,
} from "../engine";
import { findNodeById, useStudioStore } from "../store/studioStore";

const VIEWPORT_WIDTHS: Record<Breakpoint, string> = {
  desktop: "100%",
  tablet: "768px",
  mobile: "390px",
};

function stylePropsToCssString(props: Partial<StyleProps>): string {
  const lines: string[] = [];
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === "") continue;
    const kebab = k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
    lines.push(`  ${kebab}: ${v};`);
    if (kebab === "backdrop-filter") {
      lines.push(`  -webkit-backdrop-filter: ${v};`);
    }
  }
  return lines.join("\n");
}

function buildInteractivePreviewCss(
  nodes: StudioNode[],
  breakpoint: Breakpoint,
  activeState: ElementState,
  previewMode: boolean,
  tokens: Record<string, string> = {},
  remotePeers: Array<{ selectedNodeId: string | null; color: string }> = []
): string {
  const chunks: string[] = [generateAllAnimationKeyframesCss()];
  const tokenEntries = Object.entries(tokens);
  if (tokenEntries.length > 0) {
    chunks.push(
      `:root {\n${tokenEntries.map(([k, v]) => `  ${k.startsWith("--") ? k : `--${k}`}: ${v};`).join("\n")}\n}`
    );
  }
  const cascadeBps: Breakpoint[] =
    breakpoint === "desktop"
      ? ["desktop"]
      : breakpoint === "tablet"
        ? ["desktop", "tablet"]
        : ["desktop", "tablet", "mobile"];

  const visit = (node: StudioNode) => {
    const sel = `.wt-canvas-node-${node.id}`;
    const baseMerged: Partial<StyleProps> = {};
    for (const bp of cascadeBps) {
      Object.assign(baseMerged, node.styles[bp]?.default ?? {});
    }
    if (!previewMode && activeState !== "default") {
      for (const bp of cascadeBps) {
        Object.assign(baseMerged, node.styles[bp]?.[activeState] ?? {});
      }
    }
    if (node.textContent?.includes("\n") && !baseMerged.whiteSpace) {
      (baseMerged as Record<string, string>).whiteSpace = "pre-line";
    }
    const baseBody = stylePropsToCssString(baseMerged);
    if (baseBody) {
      chunks.push(`${sel} {\n${baseBody}\n}`);
    }

    for (const state of ["hover", "active", "focus"] as const) {
      const merged: Partial<StyleProps> = {};
      for (const bp of cascadeBps) {
        Object.assign(merged, node.styles[bp]?.[state] ?? {});
      }
      const body = stylePropsToCssString(merged);
      if (body) {
        chunks.push(`${sel}:${state} {\n${body}\n}`);
      }
    }

    for (const binding of node.animations) {
      if (binding.presetId === "custom-keyframe") {
        chunks.push(generateCustomKeyframeCss(sel, binding));
      } else {
        const css = generateBindingCss(sel, binding);
        if (css) chunks.push(css);
      }
    }

    for (const child of node.children) visit(child);
  };

  for (const n of nodes) visit(n);

  if (!previewMode) {
    for (const peer of remotePeers) {
      if (peer.selectedNodeId) {
        chunks.push(
          `.wt-canvas-node-${peer.selectedNodeId} { outline: 2px solid ${peer.color}; outline-offset: 3px; }`
        );
      }
    }
  }
  return chunks.join("\n\n");
}

function resolveKwgtFormulas(text: string | undefined): string | undefined {
  if (!text) return text;
  if (!text.includes("{{") && !text.includes("$df(")) return text;
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  const dateStr = now.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  const dayStr = now.toLocaleDateString(undefined, { weekday: "long" });
  return text
    .replace(/\{\{time\}\}|\$df\(hh:mm\)\$/gi, `${hh}:${mm}`)
    .replace(/\{\{date\}\}/gi, dateStr)
    .replace(/\{\{day\}\}/gi, dayStr)
    .replace(/\{\{year\}\}/gi, String(now.getFullYear()));
}

interface NodeRendererProps {
  node: StudioNode;
  isRoot?: boolean;
}

const CanvasNodeView: React.FC<NodeRendererProps> = ({ node, isRoot }) => {
  const breakpoint = useStudioStore((s) => s.breakpoint);
  const previewMode = useStudioStore((s) => s.previewMode);
  const selectedNodeId = useStudioStore((s) => s.selectedNodeId);
  const selectNode = useStudioStore((s) => s.selectNode);
  const updateNodeMeta = useStudioStore((s) => s.updateNodeMeta);
  const [inlineEditing, setInlineEditing] = useState(false);

  const isSelected = !previewMode && selectedNodeId === node.id;
  const isHidden = node.hiddenOn?.includes(breakpoint) ?? false;

  if (isHidden && previewMode) {
    return null;
  }

  const inlineStyle: React.CSSProperties = {};
  if (isHidden && !previewMode) {
    inlineStyle.opacity = 0.28;
    inlineStyle.outline = "1px dashed rgba(244, 63, 94, 0.7)";
  }
  if (isRoot) {
    inlineStyle.position = "relative";
  }

  const preserved = (node.sourceMeta?.preservedClasses ?? []).join(" ");
  const className = [
    `wt-canvas-node-${node.id}`,
    preserved,
    !previewMode ? "wt-editable-node" : "",
    isSelected ? "ring-2 ring-indigo-500 ring-offset-2 ring-offset-[#0b0d12]" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const safeAttrs: Record<string, string> = {};
  for (const [k, v] of Object.entries(node.attributes ?? {})) {
    if (k === "class" || k === "style" || k.startsWith("on")) continue;
    safeAttrs[k] = v;
  }

  const handleClick = (e: React.MouseEvent) => {
    if (previewMode) return;
    e.stopPropagation();
    e.preventDefault();
    selectNode(node.id);
  };

  const handleDoubleClick = (e: React.MouseEvent) => {
    if (previewMode || node.children.length > 0) return;
    if (node.tagName === "img" || node.tagName === "hr" || node.tagName === "svg") return;
    e.stopPropagation();
    setInlineEditing(true);
  };

  const Tag = (node.tagName === "body" ? "div" : node.tagName || "div") as React.ElementType;

  if (Tag === "img") {
    return (
      <img
        {...safeAttrs}
        src={safeAttrs.src || "https://placehold.co/600x320/1e293b/94a3b8?text=Image"}
        alt={safeAttrs.alt || node.name}
        className={className}
        style={inlineStyle}
        onClick={handleClick}
      />
    );
  }

  if (Tag === "hr") {
    return <hr {...safeAttrs} className={className} style={inlineStyle} onClick={handleClick} />;
  }

  if (Tag === "svg" && node.rawHtml !== undefined) {
    return (
      <svg
        {...safeAttrs}
        className={className}
        style={inlineStyle}
        onClick={handleClick}
        dangerouslySetInnerHTML={{ __html: node.rawHtml }}
      />
    );
  }

  return (
    <Tag
      {...safeAttrs}
      className={className}
      style={inlineStyle}
      contentEditable={inlineEditing}
      suppressContentEditableWarning
      onClick={handleClick}
      onDoubleClick={handleDoubleClick}
      onBlur={(e: React.FocusEvent<HTMLElement>) => {
        if (!inlineEditing) return;
        setInlineEditing(false);
        const nextText = e.currentTarget.innerText;
        if (nextText !== (node.textContent ?? "")) {
          updateNodeMeta(node.id, { textContent: nextText });
        }
      }}
    >
      {inlineEditing ? node.textContent : resolveKwgtFormulas(node.textContent)}
      {node.children.map((child) => (
        <CanvasNodeView key={child.id} node={child} />
      ))}
    </Tag>
  );
};

export const Canvas: React.FC = () => {
  const project = useStudioStore((s) => s.project);
  const activePageId = useStudioStore((s) => s.activePageId);
  const selectedNodeId = useStudioStore((s) => s.selectedNodeId);
  const breakpoint = useStudioStore((s) => s.breakpoint);
  const elementState = useStudioStore((s) => s.elementState);
  const previewMode = useStudioStore((s) => s.previewMode);
  const zoom = useStudioStore((s) => s.zoom);
  const moveNode = useStudioStore((s) => s.moveNode);
  const duplicateSelectedNode = useStudioStore((s) => s.duplicateSelectedNode);
  const deleteNode = useStudioStore((s) => s.deleteNode);
  const selectNode = useStudioStore((s) => s.selectNode);
  const canvasReplayTick = useStudioStore((s) => s.canvasReplayTick);
  const triggerCanvasReplay = useStudioStore((s) => s.triggerCanvasReplay);
  const collabPeers = useStudioStore((s) => s.collabPeers);
  const collabSelfClientId = useStudioStore((s) => s.collabSelfClientId);

  const remotePeers = useMemo(
    () => collabPeers.filter((p) => p.clientId !== collabSelfClientId),
    [collabPeers, collabSelfClientId]
  );

  const [liveAppUrl, setLiveAppUrl] = useState<string | null>(null);
  const [liveAppMode, setLiveAppMode] = useState(false);
  const [liveAppBusy, setLiveAppBusy] = useState(false);
  const [liveAppError, setLiveAppError] = useState<string | null>(null);

  const isLocalHost =
    typeof window !== "undefined" &&
    /^(localhost|127\.0\.0\.1|10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.)/.test(
      window.location.hostname
    );

  const isReactOrNext =
    isLocalHost &&
    (project.sourceKind === "react-vite" || project.sourceKind === "nextjs") &&
    Boolean(project.linkedGithub?.originalFiles);

  // Hot-sync WebTouch CSS overrides to running local React/Next.js dev server
  useEffect(() => {
    if (!liveAppMode || !liveAppUrl || !isReactOrNext) return;
    const timer = window.setTimeout(() => {
      const patchedFiles = exportStudioProject(project, {
        animationKeyframesCss: generateAllAnimationKeyframesCss(),
        animationBindingCss: generateBindingCss,
      });
      fetch("/api/workspace/write-overrides", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ patchedFiles }),
      }).catch(() => {});
    }, 350);
    return () => window.clearTimeout(timer);
  }, [project, liveAppMode, liveAppUrl, isReactOrNext]);

  const handleToggleLiveApp = async () => {
    if (liveAppMode) {
      setLiveAppMode(false);
      return;
    }
    if (!project.linkedGithub?.originalFiles) return;
    setLiveAppBusy(true);
    setLiveAppError(null);
    try {
      const patchedFiles = exportStudioProject(project, {
        animationKeyframesCss: generateAllAnimationKeyframesCss(),
        animationBindingCss: generateBindingCss,
      });
      const res = await fetch("/api/workspace/sync-and-run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          repoKey: `${project.linkedGithub.owner}__${project.linkedGithub.repo}`,
          files: project.linkedGithub.originalFiles,
          patchedFiles,
        }),
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) throw new Error(data.error || "Failed to start dev server.");
      // Replace localhost with current host so mobile LAN access also works!
      const urlObj = new URL(data.url);
      urlObj.hostname = window.location.hostname;
      setLiveAppUrl(urlObj.toString());
      setLiveAppMode(true);
    } catch (err) {
      setLiveAppError(err instanceof Error ? err.message : "Could not run React/Next.js app.");
    } finally {
      setLiveAppBusy(false);
    }
  };

  const activePage = useMemo(
    () => project.pages.find((p) => p.id === activePageId) ?? project.pages[0],
    [project.pages, activePageId]
  );

  const selectedNode = useMemo(
    () => (selectedNodeId ? findNodeById(activePage.root, selectedNodeId) : null),
    [activePage.root, selectedNodeId]
  );

  const dynamicCss = useMemo(
    () =>
      buildInteractivePreviewCss(
        [activePage.root],
        breakpoint,
        elementState,
        previewMode,
        project.tokens,
        remotePeers
      ),
    [activePage.root, breakpoint, elementState, previewMode, project.tokens, remotePeers]
  );

  const isRootSelected = selectedNode?.id === activePage.root.id;

  return (
    <div
      className="relative flex-1 overflow-auto studio-grid-bg flex flex-col items-center p-3 sm:p-6"
      onClick={() => !previewMode && selectNode(activePage.root.id)}
    >
      <style>{dynamicCss}</style>
      {project.customCss && <style>{project.customCss}</style>}

      {/* Floating M3 Expressive Canvas Pill */}
      <div
        className="w-full max-w-[1280px] mb-3 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-3xl m3-elevated backdrop-blur-xl text-xs text-zinc-300 shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
            style={{ backgroundColor: "var(--m3-primary)" }}
          />
          <span className="font-semibold text-zinc-100 truncate">
            {breakpoint === "desktop" ? "Desktop (1280px+)" : breakpoint === "tablet" ? "Tablet (768px)" : "Mobile (390px)"}
          </span>
          {!previewMode && elementState !== "default" && (
            <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 font-semibold">
              :{elementState}
            </span>
          )}
          {selectedNode && !previewMode && (
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full m3-tonal font-medium truncate">
              {selectedNode.name}
              {selectedNode.hiddenOn?.includes(breakpoint) && <EyeOff className="w-3 h-3 text-rose-400" />}
            </span>
          )}
          {remotePeers.map((peer) => (
            <span
              key={peer.clientId}
              className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-black/40 border text-[11px] font-semibold text-white shrink-0"
              style={{ borderColor: peer.color }}
              title={`${peer.name} is viewing ${peer.breakpoint}`}
            >
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: peer.color }} />
              {peer.name}
            </span>
          ))}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isReactOrNext && (
            <button
              type="button"
              disabled={liveAppBusy}
              onClick={handleToggleLiveApp}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold m3-spring ${
                liveAppMode
                  ? "bg-emerald-400 text-zinc-950 shadow"
                  : "m3-elevated text-zinc-200 hover:brightness-125"
              }`}
              title="Run the real React / Next.js repo locally with live WebTouch HMR overrides"
            >
              {liveAppBusy ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Radio className="w-3 h-3" />
              )}
              <span>{liveAppMode ? "Tree View" : "Live App"}</span>
            </button>
          )}

          <button
            type="button"
            onClick={triggerCanvasReplay}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full m3-tonal hover:brightness-110 m3-spring text-xs font-semibold"
            title="Replay entrance & loop animations"
          >
            <Play className="w-3 h-3" />
            <span className="hidden sm:inline">Replay FX</span>
          </button>

          {selectedNode && !isRootSelected && !previewMode && (
            <>
              <button
                type="button"
                onClick={() => moveNode(selectedNode.id, "up")}
                className="p-1.5 rounded-full bg-white/5 hover:bg-white/10 text-zinc-200 m3-spring"
                title="Move Up"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => moveNode(selectedNode.id, "down")}
                className="p-1.5 rounded-full bg-white/5 hover:bg-white/10 text-zinc-200 m3-spring"
                title="Move Down"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => duplicateSelectedNode(selectedNode.id)}
                className="p-1.5 rounded-full bg-white/5 hover:bg-white/10 text-zinc-200 m3-spring"
                title="Duplicate Element"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => deleteNode(selectedNode.id)}
                className="p-1.5 rounded-full bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 m3-spring"
                title="Delete Element"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      {liveAppError && (
        <div className="w-full max-w-[1280px] mb-2 px-4 py-2 rounded-2xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-200">
          {liveAppError}
        </div>
      )}

      {/* Responsive Frame */}
      <div
        key={canvasReplayTick}
        className={`transition-all duration-300 origin-top rounded-2xl overflow-hidden shadow-[0_25px_70px_rgba(0,0,0,0.65)] border ${
          breakpoint === "mobile"
            ? "border-zinc-700 ring-8 ring-zinc-900/90 rounded-[32px]"
            : breakpoint === "tablet"
              ? "border-zinc-700/80 ring-4 ring-zinc-900/80 rounded-[24px]"
              : "border-zinc-800/80"
        }`}
        style={{
          width: VIEWPORT_WIDTHS[breakpoint],
          maxWidth: breakpoint === "desktop" ? "1280px" : VIEWPORT_WIDTHS[breakpoint],
          transform: zoom !== 1 ? `scale(${zoom})` : undefined,
          minHeight: "640px",
        }}
      >
        {liveAppMode && liveAppUrl ? (
          <div className="relative w-full h-[680px] bg-white">
            <button
              type="button"
              onClick={() => {
                const u = new URL(liveAppUrl);
                u.searchParams.set("wt", String(Date.now()));
                setLiveAppUrl(u.toString());
              }}
              className="absolute top-2 right-2 z-10 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-zinc-900/80 text-white text-[11px]"
            >
              <RefreshCw className="w-3 h-3" /> Reload
            </button>
            <iframe
              src={liveAppUrl}
              title="Live React/Next.js Preview"
              className="w-full h-full border-0"
            />
          </div>
        ) : (
          <CanvasNodeView node={activePage.root} isRoot />
        )}
      </div>
    </div>
  );
};
