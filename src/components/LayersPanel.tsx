import React, { useMemo, useState } from "react";
import {
  Box,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  GripVertical,
  Image as ImageIcon,
  LayoutGrid,
  Minus,
  MousePointerClick,
  Plus,
  Sparkles,
  Square,
  Type,
} from "lucide-react";
import { ELEMENT_TEMPLATES, type NodeType, type StudioNode } from "../engine";
import { useStudioStore } from "../store/studioStore";

function getNodeIcon(type: NodeType) {
  switch (type) {
    case "page":
    case "section":
      return <Square className="w-3.5 h-3.5 text-indigo-300 shrink-0" />;
    case "grid":
      return <LayoutGrid className="w-3.5 h-3.5 text-cyan-300 shrink-0" />;
    case "tile":
    case "card":
      return <Sparkles className="w-3.5 h-3.5 text-purple-300 shrink-0" />;
    case "button":
      return <MousePointerClick className="w-3.5 h-3.5 text-emerald-300 shrink-0" />;
    case "heading":
    case "text":
      return <Type className="w-3.5 h-3.5 text-amber-300 shrink-0" />;
    case "image":
    case "svg":
      return <ImageIcon className="w-3.5 h-3.5 text-pink-300 shrink-0" />;
    case "divider":
      return <Minus className="w-3.5 h-3.5 text-zinc-400 shrink-0" />;
    default:
      return <Box className="w-3.5 h-3.5 text-zinc-400 shrink-0" />;
  }
}

const CONTAINER_TYPES = new Set<NodeType>(["page", "section", "container", "grid", "tile", "card"]);

interface LayerRowProps {
  node: StudioNode;
  depth: number;
  draggedId: string | null;
  setDraggedId: (id: string | null) => void;
}

const LayerRow: React.FC<LayerRowProps> = ({ node, depth, draggedId, setDraggedId }) => {
  const [expanded, setExpanded] = useState(true);
  const [dropPos, setDropPos] = useState<"before" | "after" | "inside" | null>(null);

  const selectedNodeId = useStudioStore((s) => s.selectedNodeId);
  const breakpoint = useStudioStore((s) => s.breakpoint);
  const selectNode = useStudioStore((s) => s.selectNode);
  const updateNodeMeta = useStudioStore((s) => s.updateNodeMeta);
  const reorderNode = useStudioStore((s) => s.reorderNode);

  const isSelected = selectedNodeId === node.id;
  const isHidden = node.hiddenOn?.includes(breakpoint) ?? false;
  const hasChildren = node.children.length > 0;
  const isContainer = CONTAINER_TYPES.has(node.type);

  const toggleHide = (e: React.MouseEvent) => {
    e.stopPropagation();
    const prev = node.hiddenOn ?? [];
    const next = prev.includes(breakpoint)
      ? prev.filter((b) => b !== breakpoint)
      : [...prev, breakpoint];
    updateNodeMeta(node.id, { hiddenOn: next.length > 0 ? next : undefined });
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (!draggedId || draggedId === node.id) return;
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = (e.clientY - rect.top) / rect.height;
    if (depth === 0) {
      setDropPos("inside");
    } else if (isContainer && ratio > 0.28 && ratio < 0.72) {
      setDropPos("inside");
    } else if (ratio < 0.5) {
      setDropPos("before");
    } else {
      setDropPos("after");
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (draggedId && draggedId !== node.id && dropPos) {
      reorderNode(draggedId, node.id, dropPos);
    }
    setDropPos(null);
    setDraggedId(null);
  };

  return (
    <div>
      <div
        draggable={depth > 0}
        onDragStart={(e) => {
          if (depth === 0) return;
          e.stopPropagation();
          setDraggedId(node.id);
          e.dataTransfer.effectAllowed = "move";
        }}
        onDragEnd={() => {
          setDraggedId(null);
          setDropPos(null);
        }}
        onDragOver={handleDragOver}
        onDragLeave={() => setDropPos(null)}
        onDrop={handleDrop}
        onClick={() => selectNode(node.id)}
        className={`group relative flex items-center justify-between gap-1.5 py-1.5 pr-2.5 rounded-full cursor-pointer text-xs m3-spring ${
          isSelected
            ? "m3-tonal font-semibold"
            : "text-zinc-300 hover:bg-white/5 border border-transparent"
        } ${dropPos === "inside" ? "ring-2 ring-cyan-400/70 bg-cyan-500/10" : ""}`}
        style={{ paddingLeft: `${8 + depth * 12}px` }}
      >
        {dropPos === "before" && (
          <div className="absolute inset-x-2 -top-0.5 h-0.5 rounded-full bg-cyan-400 pointer-events-none" />
        )}
        {dropPos === "after" && (
          <div className="absolute inset-x-2 -bottom-0.5 h-0.5 rounded-full bg-cyan-400 pointer-events-none" />
        )}

        <div className="flex items-center gap-1 min-w-0">
          {depth > 0 && (
            <GripVertical className="w-3 h-3 text-zinc-600 group-hover:text-zinc-400 cursor-grab shrink-0" />
          )}
          {hasChildren ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setExpanded((v) => !v);
              }}
              className="p-0.5 text-zinc-500 hover:text-zinc-200"
            >
              {expanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
            </button>
          ) : (
            <span className="w-3.5 shrink-0" />
          )}
          {getNodeIcon(node.type)}
          <span className={`truncate ${isHidden ? "line-through text-zinc-500" : ""}`}>
            {node.name}
          </span>
          {node.animations.length > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-purple-500/20 text-[10px] text-purple-200 font-semibold">
              {node.animations.length}fx
            </span>
          )}
        </div>

        {depth > 0 && (
          <button
            type="button"
            onClick={toggleHide}
            className={`p-1 rounded-full m3-spring ${
              isHidden
                ? "text-rose-300 bg-rose-500/15"
                : "opacity-0 group-hover:opacity-100 text-zinc-400 hover:text-white"
            }`}
            title={`Toggle visibility on ${breakpoint}`}
          >
            {isHidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
          </button>
        )}
      </div>

      {hasChildren && expanded && (
        <div className="mt-0.5 space-y-0.5">
          {node.children.map((child) => (
            <LayerRow
              key={child.id}
              node={child}
              depth={depth + 1}
              draggedId={draggedId}
              setDraggedId={setDraggedId}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export const LayersPanel: React.FC<{ mode?: "full" | "add-only" }> = ({ mode = "full" }) => {
  const project = useStudioStore((s) => s.project);
  const activePageId = useStudioStore((s) => s.activePageId);
  const addElementFromTemplate = useStudioStore((s) => s.addElementFromTemplate);
  const setMobileSheet = useStudioStore((s) => s.setMobileSheet);
  const [draggedId, setDraggedId] = useState<string | null>(null);

  const activePage = useMemo(
    () => project.pages.find((p) => p.id === activePageId) ?? project.pages[0],
    [project.pages, activePageId]
  );

  return (
    <div className="flex flex-col h-full text-zinc-100">
      <div className="p-3.5 border-b border-white/8">
        <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-2.5">
          Add Widget / Element
        </div>
        <div className="grid grid-cols-2 gap-2">
          {ELEMENT_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => {
                addElementFromTemplate(tpl.id);
                setMobileSheet("none");
              }}
              className="flex items-center gap-2 px-3 py-2.5 rounded-2xl m3-elevated hover:brightness-125 hover:scale-[1.02] active:scale-95 text-left text-xs font-medium text-zinc-100 m3-spring group"
              title={tpl.description}
            >
              <span className="w-5 h-5 rounded-full m3-tonal flex items-center justify-center shrink-0">
                <Plus className="w-3 h-3" />
              </span>
              <span className="truncate">{tpl.label}</span>
            </button>
          ))}
        </div>
      </div>

      {mode === "full" && (
        <div className="flex-1 overflow-y-auto p-3.5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
              Layers · Drag to Reorder
            </span>
          </div>
          <LayerRow
            node={activePage.root}
            depth={0}
            draggedId={draggedId}
            setDraggedId={setDraggedId}
          />
        </div>
      )}
    </div>
  );
};
