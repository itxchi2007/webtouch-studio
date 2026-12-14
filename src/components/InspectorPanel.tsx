import React, { useMemo, useState } from "react";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowRight,
  LayoutGrid,
  MoveHorizontal,
  Palette,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Type as TypeIcon,
  Wand2,
} from "lucide-react";
import {
  ANIMATION_PRESETS,
  EASING_PRESETS,
  generateAllAnimationKeyframesCss,
  type AnimationCategory,
} from "../animations";
import {
  MOTION_FX_RECIPES,
  type AnimationTrigger,
  type Breakpoint,
  type CustomKeyframeSpec,
  type ElementState,
  type StyleProps,
} from "../engine";
import {
  findNodeById,
  useStudioStore,
  type InspectorTab,
} from "../store/studioStore";

const TABS: { id: InspectorTab; label: string; icon: React.ReactNode }[] = [
  { id: "paint", label: "Style", icon: <Palette className="w-3.5 h-3.5" /> },
  { id: "layout", label: "Position", icon: <MoveHorizontal className="w-3.5 h-3.5" /> },
  { id: "type", label: "Font", icon: <TypeIcon className="w-3.5 h-3.5" /> },
  { id: "motion", label: "Effects", icon: <Sparkles className="w-3.5 h-3.5" /> },
  { id: "content", label: "Content", icon: <TypeIcon className="w-3.5 h-3.5" /> },
];

const COLOR_SWATCHES = [
  "transparent",
  "#ffffff",
  "#e2e8f0",
  "#94a3b8",
  "#1e293b",
  "#090b10",
  "#6366f1",
  "#8b5cf6",
  "#22d3ee",
  "#10b981",
  "#fb7185",
  "#fbbf24",
];

const GRADIENT_PRESETS = [
  { label: "Indigo Cyan", val: "linear-gradient(135deg, #6366f1 0%, #8b5cf6 50%, #06b6d4 100%)" },
  { label: "Sunset Glow", val: "linear-gradient(135deg, #f43f5e 0%, #fb923c 100%)" },
  { label: "Mint Breeze", val: "linear-gradient(135deg, #10b981 0%, #06b6d4 100%)" },
  { label: "Dark Glass", val: "linear-gradient(160deg, rgba(30,41,59,0.85) 0%, rgba(15,23,42,0.92) 100%)" },
];

const SHADOW_PRESETS = [
  { label: "Flat", val: "none" },
  { label: "Soft", val: "0 8px 24px rgba(0, 0, 0, 0.25)" },
  { label: "Floating", val: "0 18px 44px rgba(0, 0, 0, 0.45)" },
  { label: "Neon", val: "0 12px 34px rgba(99, 102, 241, 0.5)" },
];

const ALIGN_CELLS: Array<{
  id: string;
  label: string;
  h: "flex-start" | "center" | "flex-end";
  v: "flex-start" | "center" | "flex-end";
  textAlign: "left" | "center" | "right";
}> = [
  { id: "tl", label: "Top Left", h: "flex-start", v: "flex-start", textAlign: "left" },
  { id: "tc", label: "Top Center", h: "center", v: "flex-start", textAlign: "center" },
  { id: "tr", label: "Top Right", h: "flex-end", v: "flex-start", textAlign: "right" },
  { id: "ml", label: "Middle Left", h: "flex-start", v: "center", textAlign: "left" },
  { id: "mc", label: "Dead Center", h: "center", v: "center", textAlign: "center" },
  { id: "mr", label: "Middle Right", h: "flex-end", v: "center", textAlign: "right" },
  { id: "bl", label: "Bottom Left", h: "flex-start", v: "flex-end", textAlign: "left" },
  { id: "bc", label: "Bottom Center", h: "center", v: "flex-end", textAlign: "center" },
  { id: "br", label: "Bottom Right", h: "flex-end", v: "flex-end", textAlign: "right" },
];

function parsePx(raw: string | undefined, fallback = 0): number {
  if (!raw) return fallback;
  const m = raw.match(/-?\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : fallback;
}

function hexToTranslucentRgba(hexOrColor: string, alpha = 0.52): string {
  const m = hexOrColor.trim().match(/^#([0-9a-fA-F]{6})$/);
  if (!m) return `rgba(30, 41, 59, ${alpha})`;
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return <label className="block text-[11px] font-medium text-zinc-400 mb-1">{children}</label>;
}

function TextInput({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
}) {
  return (
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full px-3 py-1.5 rounded-xl bg-black/25 border border-white/10 focus:border-[var(--m3-primary)] focus:outline-none text-xs text-zinc-100 placeholder:text-zinc-600"
    />
  );
}

function SelectInput({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (val: string) => void;
  options: { label: string; value: string }[];
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full px-3 py-1.5 rounded-xl bg-black/25 border border-white/10 focus:border-[var(--m3-primary)] focus:outline-none text-xs text-zinc-100"
    >
      {options.map((opt) => (
        <option key={opt.value} value={opt.value} className="bg-zinc-900">
          {opt.label}
        </option>
      ))}
    </select>
  );
}

function ColorInput({
  value,
  onChange,
  placeholder = "#ffffff",
  showSwatches = false,
}: {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  showSwatches?: boolean;
}) {
  const safeHex = /^#[0-9a-fA-F]{6}$/.test(value) ? value : "#8b93ff";
  return (
    <div className="space-y-2">
      {showSwatches && (
        <div className="flex flex-wrap gap-1.5">
          {COLOR_SWATCHES.map((swatch) => (
            <button
              key={swatch}
              type="button"
              onClick={() => onChange(swatch)}
              className={`w-6 h-6 rounded-full border m3-spring ${
                value === swatch ? "scale-115 ring-2 ring-white" : "border-white/20 hover:scale-110"
              }`}
              style={{
                background:
                  swatch === "transparent"
                    ? "repeating-conic-gradient(#334155 0% 25%, #0f172a 0% 50%) 50% / 10px 10px"
                    : swatch,
              }}
              title={swatch}
            />
          ))}
        </div>
      )}
      <div className="flex items-center gap-1.5">
        <input
          type="color"
          value={safeHex}
          onChange={(e) => onChange(e.target.value)}
          className="w-8 h-8 rounded-full bg-transparent border border-white/15 cursor-pointer shrink-0 p-0.5"
        />
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full px-3 py-1.5 rounded-xl bg-black/25 border border-white/10 focus:border-[var(--m3-primary)] focus:outline-none text-xs text-zinc-100 font-mono"
        />
      </div>
    </div>
  );
}

export const InspectorPanel: React.FC = () => {
  const project = useStudioStore((s) => s.project);
  const activePageId = useStudioStore((s) => s.activePageId);
  const selectedNodeId = useStudioStore((s) => s.selectedNodeId);
  const breakpoint = useStudioStore((s) => s.breakpoint);
  const elementState = useStudioStore((s) => s.elementState);
  const inspectorTab = useStudioStore((s) => s.inspectorTab);
  const inspectorMode = useStudioStore((s) => s.inspectorMode);

  const setElementState = useStudioStore((s) => s.setElementState);
  const setInspectorTab = useStudioStore((s) => s.setInspectorTab);
  const setInspectorMode = useStudioStore((s) => s.setInspectorMode);
  const updateNodeMeta = useStudioStore((s) => s.updateNodeMeta);
  const updateNodeStyle = useStudioStore((s) => s.updateNodeStyle);
  const clearNodeBreakpointState = useStudioStore((s) => s.clearNodeBreakpointState);
  const addAnimation = useStudioStore((s) => s.addAnimation);
  const updateAnimation = useStudioStore((s) => s.updateAnimation);
  const removeAnimation = useStudioStore((s) => s.removeAnimation);
  const triggerCanvasReplay = useStudioStore((s) => s.triggerCanvasReplay);
  const setDesignToken = useStudioStore((s) => s.setDesignToken);
  const deleteDesignToken = useStudioStore((s) => s.deleteDesignToken);

  const [newTokenKey, setNewTokenKey] = useState("--wt-brand");
  const [newTokenVal, setNewTokenVal] = useState("#6366f1");
  const [animFilter, setAnimFilter] = useState<AnimationCategory | "all">("all");
  const [motionView, setMotionView] = useState<"recipes" | "presets" | "custom">("recipes");
  const [gradStart, setGradStart] = useState("#6366f1");
  const [gradEnd, setGradEnd] = useState("#22d3ee");
  const [gradAngle, setGradAngle] = useState("135");

  const [customTrigger, setCustomTrigger] = useState<AnimationTrigger>("mount");
  const [customDuration, setCustomDuration] = useState(550);
  const [customDelay, setCustomDelay] = useState(0);
  const [customEasing, setCustomEasing] = useState("cubic-bezier(0.34, 1.56, 0.64, 1)");
  const [customSpec, setCustomSpec] = useState<CustomKeyframeSpec>({
    fromY: 24,
    fromScale: 0.9,
    fromRotate: 0,
    fromRotateX: 0,
    fromRotateY: 0,
    fromOpacity: 0,
    fromBlur: 6,
    toY: 0,
    toScale: 1,
    toRotate: 0,
    toRotateX: 0,
    toRotateY: 0,
    toOpacity: 1,
    toBlur: 0,
    direction: "normal",
    glowColor: "",
  });

  const activePage = useMemo(
    () => project.pages.find((p) => p.id === activePageId) ?? project.pages[0],
    [project.pages, activePageId]
  );

  const node = useMemo(
    () => (selectedNodeId ? findNodeById(activePage.root, selectedNodeId) : null),
    [activePage.root, selectedNodeId]
  );

  const previewKeyframesCss = useMemo(() => generateAllAnimationKeyframesCss(), []);

  if (!node) {
    return (
      <div className="h-full flex items-center justify-center p-6 text-center text-xs text-zinc-400">
        Tap or click any button, tile, heading, or card on the canvas to customize it.
      </div>
    );
  }

  const cascadeBps: Breakpoint[] =
    breakpoint === "desktop"
      ? ["desktop"]
      : breakpoint === "tablet"
        ? ["desktop", "tablet"]
        : ["desktop", "tablet", "mobile"];

  const effectiveStyle: Partial<StyleProps> = {};
  for (const bp of cascadeBps) {
    Object.assign(effectiveStyle, node.styles[bp]?.default ?? {});
  }
  if (elementState !== "default") {
    for (const bp of cascadeBps) {
      Object.assign(effectiveStyle, node.styles[bp]?.[elementState] ?? {});
    }
  }

  const directOverrideCount = Object.keys(node.styles[breakpoint]?.[elementState] ?? {}).length;
  const val = (k: keyof StyleProps) => effectiveStyle[k] ?? "";
  const setStyle = (patch: Partial<StyleProps>) => updateNodeStyle(node.id, patch);

  const isInlineTag = node.tagName === "span" || node.tagName === "a";
  const ensureBoxDisplay = (): Partial<StyleProps> =>
    isInlineTag && !val("display") ? { display: "inline-block" } : {};

  const handleSolidBackgroundChange = (v: string) => {
    if (v && v !== "transparent") {
      setStyle({ backgroundColor: v, backgroundImage: "" });
    } else {
      setStyle({ backgroundColor: v });
    }
  };

  const handleBlurSliderChange = (px: number) => {
    if (px === 0) {
      setStyle({ backdropFilter: "" });
      return;
    }
    const curBg = val("backgroundColor");
    const needsTranslucent =
      !curBg || curBg === "transparent" || /^#[0-9a-fA-F]{3,6}$/.test(curBg);
    setStyle({
      backdropFilter: `blur(${px}px)`,
      ...(needsTranslucent
        ? { backgroundColor: hexToTranslucentRgba(curBg || "#1e293b", 0.52) }
        : {}),
    });
  };

  const handleSelfAlign = (mode: "left" | "center" | "right" | "full") => {
    const curDisplay = val("display");
    const boxDisplay =
      curDisplay === "inline-flex"
        ? "flex"
        : isInlineTag && (!curDisplay || curDisplay === "inline")
          ? "block"
          : curDisplay || undefined;

    if (mode === "full") {
      setStyle({
        ...(boxDisplay ? { display: boxDisplay } : {}),
        alignSelf: "stretch",
        width: "100%",
        maxWidth: "",
        marginLeft: "0px",
        marginRight: "0px",
      });
      return;
    }

    const fitWidthPatch: Partial<StyleProps> =
      val("width") === "100%" ? { width: "fit-content" } : {};

    if (mode === "left") {
      setStyle({
        ...(boxDisplay ? { display: boxDisplay } : {}),
        ...fitWidthPatch,
        alignSelf: "flex-start",
        marginLeft: "0px",
        marginRight: "auto",
        textAlign: "left",
      });
    } else if (mode === "center") {
      setStyle({
        ...(boxDisplay ? { display: boxDisplay } : {}),
        ...fitWidthPatch,
        alignSelf: "center",
        marginLeft: "auto",
        marginRight: "auto",
        textAlign: "center",
      });
    } else {
      setStyle({
        ...(boxDisplay ? { display: boxDisplay } : {}),
        ...fitWidthPatch,
        alignSelf: "flex-end",
        marginLeft: "auto",
        marginRight: "0px",
        textAlign: "right",
      });
    }
  };

  const handleTextAlign = (align: "left" | "center" | "right" | "justify") => {
    const curDisplay = val("display");
    const flexVal =
      align === "left" ? "flex-start" : align === "right" ? "flex-end" : "center";
    if (curDisplay === "flex" || curDisplay === "inline-flex") {
      const dir = val("flexDirection") || "row";
      setStyle({
        textAlign: align,
        ...(dir.startsWith("column") ? { alignItems: flexVal } : { justifyContent: flexVal }),
      });
    } else {
      setStyle({ textAlign: align });
    }
  };

  const blurMatch = val("backdropFilter").match(/blur\((\d+)/);
  const currentBlur = blurMatch ? Number(blurMatch[1]) : 0;
  const currentRadius = parsePx(val("borderTopLeftRadius"), 0);
  const currentGap = parsePx(val("gap"), 16);
  const currentPad = parsePx(val("paddingTop"), 0);
  const currentMarginV = parsePx(val("marginTop"), 0);
  const currentFontSize = parsePx(val("fontSize"), 16);

  const isVerticalStack = (val("flexDirection") || "column").startsWith("column");
  const isContainerNode = ["page", "section", "container", "grid", "tile", "card"].includes(node.type);

  const toggleBreakpointVisibility = (bp: Breakpoint) => {
    const prev = node.hiddenOn ?? [];
    const next = prev.includes(bp) ? prev.filter((x) => x !== bp) : [...prev, bp];
    updateNodeMeta(node.id, { hiddenOn: next.length > 0 ? next : undefined });
  };

  const apply3x3Align = (cell: (typeof ALIGN_CELLS)[number]) => {
    if (isVerticalStack || val("display") === "block" || !val("display")) {
      setStyle({
        display: "flex",
        flexDirection: val("flexDirection") || "column",
        alignItems: cell.h,
        justifyContent: cell.v,
        textAlign: cell.textAlign,
      });
    } else {
      setStyle({
        display: "flex",
        justifyContent: cell.h,
        alignItems: cell.v,
        textAlign: cell.textAlign,
      });
    }
  };

  const isCellActive = (cell: (typeof ALIGN_CELLS)[number]): boolean => {
    const curJ = val("justifyContent") || "flex-start";
    const curA = val("alignItems") || "stretch";
    if (isVerticalStack) return curA === cell.h && curJ === cell.v;
    return curJ === cell.h && curA === cell.v;
  };

  const filteredPresets = ANIMATION_PRESETS.filter(
    (p) => animFilter === "all" || p.category === animFilter
  );

  const handleAddCustomKeyframe = () => {
    addAnimation(node.id, {
      presetId: "custom-keyframe",
      trigger: customTrigger,
      durationMs: customDuration,
      delayMs: customDelay,
      easing: customEasing,
      iterationCount: customTrigger === "loop" ? "infinite" : 1,
      customProps: { ...customSpec } as Record<string, string | number>,
    });
    triggerCanvasReplay();
  };

  const isPro = inspectorMode === "pro";

  return (
    <div className="flex flex-col h-full text-zinc-100">
      <style>{previewKeyframesCss}</style>

      {/* Header + Easy/Pro Switch */}
      <div className="p-3.5 border-b border-white/8 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-bold text-white truncate">{node.name}</div>
            <div className="text-[10px] text-zinc-400">
              {breakpoint === "desktop" ? "Editing PC" : breakpoint === "tablet" ? "Editing Tablet" : "Editing Mobile"}
              {isPro ? ` · <${node.tagName}>` : ""}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {(breakpoint !== "desktop" || elementState !== "default") && directOverrideCount > 0 && (
              <button
                type="button"
                onClick={() => clearNodeBreakpointState(node.id, breakpoint, elementState)}
                className="p-1.5 rounded-full bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 m3-spring"
                title={`Reset ${directOverrideCount} override(s)`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
            <div className="flex p-0.5 rounded-full bg-black/35 border border-white/10 text-[10px]">
              <button
                type="button"
                onClick={() => setInspectorMode("easy")}
                className={`px-2.5 py-1 rounded-full font-bold m3-spring ${
                  !isPro ? "m3-primary-btn" : "text-zinc-400 hover:text-zinc-100"
                }`}
              >
                Easy
              </button>
              <button
                type="button"
                onClick={() => setInspectorMode("pro")}
                className={`px-2.5 py-1 rounded-full font-bold m3-spring ${
                  isPro ? "m3-primary-btn" : "text-zinc-400 hover:text-zinc-100"
                }`}
              >
                Pro
              </button>
            </div>
          </div>
        </div>

        {/* State Switcher (Simple: Normal / Hover | Pro: All 4) */}
        <div
          className={`grid gap-1 p-1 rounded-full bg-black/30 border border-white/10 ${
            isPro ? "grid-cols-4" : "grid-cols-2"
          }`}
        >
          {(isPro
            ? (["default", "hover", "active", "focus"] as ElementState[])
            : (["default", "hover"] as ElementState[])
          ).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setElementState(st)}
              className={`py-1 rounded-full text-[11px] font-semibold m3-spring ${
                elementState === st
                  ? "m3-tonal"
                  : "text-zinc-400 hover:text-zinc-100"
              }`}
            >
              {st === "default" ? "Normal" : st === "hover" ? (isPro ? ":hover" : "When Hovered") : `:${st}`}
            </button>
          ))}
        </div>

        {/* Friendly Tabs */}
        <div className="grid grid-cols-5 gap-1.5">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setInspectorTab(tab.id)}
              className={`flex flex-col items-center justify-center gap-1 py-2 rounded-2xl text-[10px] font-semibold m3-spring ${
                inspectorTab === tab.id
                  ? "m3-tonal scale-[1.03]"
                  : "m3-elevated text-zinc-400 hover:text-zinc-100"
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {/* ================= LOOK (PAINT) ================= */}
        {inspectorTab === "paint" && (
          <>
            {/* 1-Click Surface Recipes */}
            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                Quick Card Styles
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setStyle({
                      backgroundColor: "rgba(30, 41, 59, 0.55)",
                      backgroundImage: "",
                      backdropFilter: "blur(18px)",
                      borderTopWidth: "1px",
                      borderRightWidth: "1px",
                      borderBottomWidth: "1px",
                      borderLeftWidth: "1px",
                      borderStyle: "solid",
                      borderColor: "rgba(255, 255, 255, 0.2)",
                      boxShadow: "0 16px 40px rgba(0, 0, 0, 0.35)",
                    })
                  }
                  className="flex items-center gap-2 px-3 py-2 rounded-2xl m3-tonal text-xs font-semibold m3-spring"
                >
                  <Wand2 className="w-3.5 h-3.5 shrink-0" />
                  Frosted Glass
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setStyle({
                      backgroundColor: "#141824",
                      backgroundImage: "",
                      backdropFilter: "",
                      borderTopWidth: "1px",
                      borderRightWidth: "1px",
                      borderBottomWidth: "1px",
                      borderLeftWidth: "1px",
                      borderStyle: "solid",
                      borderColor: "rgba(148, 163, 184, 0.18)",
                      boxShadow: "0 12px 28px rgba(0, 0, 0, 0.35)",
                    })
                  }
                  className="px-3 py-2 rounded-2xl m3-elevated hover:brightness-125 text-xs font-semibold text-left"
                >
                  Clean Dark Card
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setStyle({
                      backgroundImage: "linear-gradient(135deg, #6366f1 0%, #8b5cf6 50%, #06b6d4 100%)",
                      color: "#ffffff",
                      borderTopWidth: "0px",
                      borderRightWidth: "0px",
                      borderBottomWidth: "0px",
                      borderLeftWidth: "0px",
                      boxShadow: "0 12px 30px rgba(99, 102, 241, 0.45)",
                    })
                  }
                  className="px-3 py-2 rounded-2xl m3-elevated hover:brightness-125 text-xs font-semibold text-left"
                >
                  Gradient Pop
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setStyle({
                      backgroundColor: "transparent",
                      backgroundImage: "",
                      backdropFilter: "",
                      boxShadow: "none",
                      borderTopWidth: "0px",
                      borderRightWidth: "0px",
                      borderBottomWidth: "0px",
                      borderLeftWidth: "0px",
                    })
                  }
                  className="px-3 py-2 rounded-2xl m3-elevated hover:brightness-125 text-xs font-semibold text-left"
                >
                  Minimal Clear
                </button>
              </div>
            </div>

            {/* Color & Gradients */}
            <div className="space-y-2.5 pt-2 border-t border-white/8">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Background Color
                </span>
                {val("backgroundImage") && (
                  <span className="text-[10px] text-amber-300">Gradient active (picking replaces)</span>
                )}
              </div>
              <ColorInput
                value={val("backgroundColor")}
                onChange={handleSolidBackgroundChange}
                placeholder="transparent"
                showSwatches
              />

              <FieldLabel>Gradients</FieldLabel>
              <div className="grid grid-cols-2 gap-1.5">
                {GRADIENT_PRESETS.map((g) => (
                  <button
                    key={g.label}
                    type="button"
                    onClick={() => setStyle({ backgroundImage: g.val })}
                    className="flex items-center gap-2 px-2.5 py-2 rounded-2xl m3-elevated hover:brightness-125 text-[11px] text-zinc-100 m3-spring"
                  >
                    <span
                      className="w-4 h-4 rounded-full shrink-0 border border-white/20"
                      style={{ backgroundImage: g.val }}
                    />
                    <span className="truncate">{g.label}</span>
                  </button>
                ))}
              </div>
              {val("backgroundImage") && (
                <button
                  type="button"
                  onClick={() => setStyle({ backgroundImage: "" })}
                  className="text-[11px] text-rose-400 hover:underline"
                >
                  Remove gradient
                </button>
              )}

              {isPro && (
                <div className="p-3 rounded-2xl m3-elevated space-y-2">
                  <span className="text-[11px] font-semibold text-zinc-200">Custom Gradient</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    <ColorInput value={gradStart} onChange={setGradStart} />
                    <ColorInput value={gradEnd} onChange={setGradEnd} />
                    <TextInput value={gradAngle} onChange={setGradAngle} placeholder="135" />
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setStyle({
                        backgroundImage: `linear-gradient(${gradAngle || 135}deg, ${gradStart}, ${gradEnd})`,
                      })
                    }
                    className="w-full py-1.5 rounded-full m3-tonal text-[11px] font-semibold"
                  >
                    Apply Gradient
                  </button>
                </div>
              )}
            </div>

            {/* Sliders: Roundness, Blur, Opacity */}
            <div className="space-y-3 pt-2 border-t border-white/8">
              <div>
                <div className="flex justify-between items-center text-[11px] text-zinc-300 mb-1">
                  <span>Corner Roundness</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-zinc-400">
                      {currentRadius >= 999 ? "Pill" : `${currentRadius}px`}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setStyle({
                          borderTopLeftRadius: "9999px",
                          borderTopRightRadius: "9999px",
                          borderBottomRightRadius: "9999px",
                          borderBottomLeftRadius: "9999px",
                        })
                      }
                      className="px-2 py-0.5 rounded-full m3-elevated text-[10px]"
                    >
                      Pill
                    </button>
                  </div>
                </div>
                <input
                  type="range"
                  min={0}
                  max={40}
                  value={Math.min(40, currentRadius)}
                  onChange={(e) => {
                    const v = `${e.target.value}px`;
                    setStyle({
                      borderTopLeftRadius: v,
                      borderTopRightRadius: v,
                      borderBottomRightRadius: v,
                      borderBottomLeftRadius: v,
                    });
                  }}
                  className="w-full accent-[var(--m3-primary)]"
                />
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-zinc-300 mb-1">
                  <span>Frosted Glass Blur</span>
                  <span className="font-mono text-zinc-400">{currentBlur}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={36}
                  value={currentBlur}
                  onChange={(e) => handleBlurSliderChange(Number(e.target.value))}
                  className="w-full accent-[var(--m3-primary)]"
                />
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-zinc-300 mb-1">
                  <span>Transparency</span>
                  <span className="font-mono text-zinc-400">
                    {Math.round((val("opacity") ? Number(val("opacity")) : 1) * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={val("opacity") ? Number(val("opacity")) : 1}
                  onChange={(e) => setStyle({ opacity: e.target.value })}
                  className="w-full accent-[var(--m3-primary)]"
                />
              </div>
            </div>

            {/* Shadow */}
            <div className="space-y-2 pt-2 border-t border-white/8">
              <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                Shadow Depth
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {SHADOW_PRESETS.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => setStyle({ boxShadow: s.val })}
                    className={`py-1.5 rounded-full text-[11px] font-semibold m3-spring ${
                      val("boxShadow") === s.val ? "m3-tonal" : "m3-elevated text-zinc-300"
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Pro CSS Extras */}
            {isPro && (
              <div className="space-y-3 pt-2 border-t border-white/8">
                <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Pro Border, Corners &amp; Transform
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <div>
                    <FieldLabel>Border Width</FieldLabel>
                    <TextInput
                      value={val("borderTopWidth")}
                      onChange={(v) =>
                        setStyle({
                          borderTopWidth: v,
                          borderRightWidth: v,
                          borderBottomWidth: v,
                          borderLeftWidth: v,
                          borderStyle: val("borderStyle") || "solid",
                        })
                      }
                      placeholder="1px"
                    />
                  </div>
                  <div>
                    <FieldLabel>Style</FieldLabel>
                    <SelectInput
                      value={val("borderStyle") || "solid"}
                      onChange={(v) => setStyle({ borderStyle: v })}
                      options={[
                        { label: "Solid", value: "solid" },
                        { label: "Dashed", value: "dashed" },
                        { label: "Dotted", value: "dotted" },
                        { label: "None", value: "none" },
                      ]}
                    />
                  </div>
                  <div>
                    <FieldLabel>Border Color</FieldLabel>
                    <ColorInput value={val("borderColor")} onChange={(v) => setStyle({ borderColor: v })} />
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  <div><FieldLabel>TL</FieldLabel><TextInput value={val("borderTopLeftRadius")} onChange={(v) => setStyle({ borderTopLeftRadius: v })} placeholder="0px" /></div>
                  <div><FieldLabel>TR</FieldLabel><TextInput value={val("borderTopRightRadius")} onChange={(v) => setStyle({ borderTopRightRadius: v })} placeholder="0px" /></div>
                  <div><FieldLabel>BR</FieldLabel><TextInput value={val("borderBottomRightRadius")} onChange={(v) => setStyle({ borderBottomRightRadius: v })} placeholder="0px" /></div>
                  <div><FieldLabel>BL</FieldLabel><TextInput value={val("borderBottomLeftRadius")} onChange={(v) => setStyle({ borderBottomLeftRadius: v })} placeholder="0px" /></div>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <div><FieldLabel>Box Shadow</FieldLabel><TextInput value={val("boxShadow")} onChange={(v) => setStyle({ boxShadow: v })} /></div>
                  <div><FieldLabel>Transform</FieldLabel><TextInput value={val("transform")} onChange={(v) => setStyle({ transform: v })} placeholder="scale(1.03)" /></div>
                </div>
              </div>
            )}
          </>
        )}

        {/* ================= POSITION (LAYOUT) ================= */}
        {inspectorTab === "layout" && (
          <>
            {/* Where This Item Sits (Self Alignment) */}
            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                Where This Item Sits
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                <button
                  type="button"
                  onClick={() => handleSelfAlign("left")}
                  className={`flex flex-col items-center gap-1 py-2 rounded-2xl text-[10px] font-semibold m3-spring ${
                    val("alignSelf") === "flex-start" ? "m3-tonal" : "m3-elevated hover:brightness-125"
                  }`}
                >
                  <AlignLeft className="w-3.5 h-3.5" />
                  Left
                </button>
                <button
                  type="button"
                  onClick={() => handleSelfAlign("center")}
                  className={`flex flex-col items-center gap-1 py-2 rounded-2xl text-[10px] font-semibold m3-spring ${
                    val("alignSelf") === "center" ? "m3-tonal" : "m3-elevated hover:brightness-125"
                  }`}
                >
                  <AlignCenter className="w-3.5 h-3.5" />
                  Center
                </button>
                <button
                  type="button"
                  onClick={() => handleSelfAlign("right")}
                  className={`flex flex-col items-center gap-1 py-2 rounded-2xl text-[10px] font-semibold m3-spring ${
                    val("alignSelf") === "flex-end" ? "m3-tonal" : "m3-elevated hover:brightness-125"
                  }`}
                >
                  <AlignRight className="w-3.5 h-3.5" />
                  Right
                </button>
                <button
                  type="button"
                  onClick={() => handleSelfAlign("full")}
                  className={`flex flex-col items-center gap-1 py-2 rounded-2xl text-[10px] font-semibold m3-spring ${
                    val("width") === "100%" && val("alignSelf") === "stretch"
                      ? "m3-tonal"
                      : "m3-elevated hover:brightness-125"
                  }`}
                >
                  <MoveHorizontal className="w-3.5 h-3.5" />
                  Full
                </button>
              </div>
            </div>

            {/* Container Arrangement + Visual 3x3 Pad */}
            {isContainerNode && (
              <div className="space-y-3 pt-2 border-t border-white/8">
                <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  How Items Inside Line Up
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setStyle({ display: "flex", flexDirection: "column" })}
                    className={`flex flex-col items-center gap-1 py-2.5 rounded-2xl text-[11px] font-semibold m3-spring ${
                      val("display") === "flex" && isVerticalStack ? "m3-tonal" : "m3-elevated text-zinc-300"
                    }`}
                  >
                    <ArrowDown className="w-4 h-4" />
                    Stack Down
                  </button>
                  <button
                    type="button"
                    onClick={() => setStyle({ display: "flex", flexDirection: "row", flexWrap: "wrap" })}
                    className={`flex flex-col items-center gap-1 py-2.5 rounded-2xl text-[11px] font-semibold m3-spring ${
                      val("display") === "flex" && !isVerticalStack ? "m3-tonal" : "m3-elevated text-zinc-300"
                    }`}
                  >
                    <ArrowRight className="w-4 h-4" />
                    Side by Side
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setStyle({
                        display: "grid",
                        gridTemplateColumns: val("gridTemplateColumns") || "repeat(3, minmax(0, 1fr))",
                      })
                    }
                    className={`flex flex-col items-center gap-1 py-2.5 rounded-2xl text-[11px] font-semibold m3-spring ${
                      val("display") === "grid" ? "m3-tonal" : "m3-elevated text-zinc-300"
                    }`}
                  >
                    <LayoutGrid className="w-4 h-4" />
                    Card Grid
                  </button>
                </div>

                {val("display") === "grid" ? (
                  <div className="p-3 rounded-2xl m3-elevated space-y-2">
                    <FieldLabel>Cards Per Row ({breakpoint === "desktop" ? "PC" : breakpoint === "tablet" ? "Tablet" : "Phone"})</FieldLabel>
                    <div className="grid grid-cols-4 gap-1.5">
                      {[1, 2, 3, 4].map((cols) => (
                        <button
                          key={cols}
                          type="button"
                          onClick={() =>
                            setStyle({ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` })
                          }
                          className={`py-2 rounded-full text-xs font-bold m3-spring ${
                            val("gridTemplateColumns") === `repeat(${cols}, minmax(0, 1fr))`
                              ? "m3-primary-btn"
                              : "bg-black/25 text-zinc-300"
                          }`}
                        >
                          {cols}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="p-3 rounded-2xl m3-elevated space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-zinc-300">
                        Place Items Inside (Tap Any Dot)
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 w-36 mx-auto p-2 rounded-2xl bg-black/30 border border-white/10">
                      {ALIGN_CELLS.map((cell) => {
                        const active = isCellActive(cell);
                        return (
                          <button
                            key={cell.id}
                            type="button"
                            onClick={() => apply3x3Align(cell)}
                            title={cell.label}
                            className={`h-8 rounded-xl flex items-center justify-center m3-spring ${
                              active ? "m3-primary-btn" : "bg-white/5 hover:bg-white/15"
                            }`}
                          >
                            <span
                              className={`w-2 h-2 rounded-full ${
                                active ? "bg-zinc-950" : "bg-zinc-400"
                              }`}
                            />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Friendly Spacing & Width */}
            <div className="space-y-3 pt-2 border-t border-white/8">
              <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                Size &amp; Spacing
              </div>

              <div>
                <FieldLabel>Item Width</FieldLabel>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setStyle({
                        ...ensureBoxDisplay(),
                        width: "fit-content",
                        maxWidth: "",
                      })
                    }
                    className={`py-1.5 rounded-full text-[11px] font-semibold ${
                      val("width") === "fit-content" ? "m3-tonal" : "m3-elevated text-zinc-300"
                    }`}
                  >
                    Hug Content
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setStyle({
                        ...ensureBoxDisplay(),
                        width: "100%",
                        maxWidth: "",
                      })
                    }
                    className={`py-1.5 rounded-full text-[11px] font-semibold ${
                      val("width") === "100%" && !val("maxWidth") ? "m3-tonal" : "m3-elevated text-zinc-300"
                    }`}
                  >
                    Full Width
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setStyle({
                        ...ensureBoxDisplay(),
                        width: "100%",
                        maxWidth: "420px",
                      })
                    }
                    className={`py-1.5 rounded-full text-[11px] font-semibold ${
                      val("maxWidth") === "420px" ? "m3-tonal" : "m3-elevated text-zinc-300"
                    }`}
                  >
                    Medium Box
                  </button>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-zinc-300 mb-1">
                  <span>Gap Between Items</span>
                  <span className="font-mono text-zinc-400">{currentGap}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={64}
                  value={Math.min(64, currentGap)}
                  onChange={(e) => setStyle({ gap: `${e.target.value}px` })}
                  className="w-full accent-[var(--m3-primary)]"
                />
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-zinc-300 mb-1">
                  <span>Inside Padding</span>
                  <span className="font-mono text-zinc-400">{currentPad}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={72}
                  value={Math.min(72, currentPad)}
                  onChange={(e) => {
                    const v = `${e.target.value}px`;
                    setStyle({
                      ...ensureBoxDisplay(),
                      paddingTop: v,
                      paddingBottom: v,
                      paddingLeft: v,
                      paddingRight: v,
                    });
                  }}
                  className="w-full accent-[var(--m3-primary)]"
                />
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-zinc-300 mb-1">
                  <span>Space Above &amp; Below</span>
                  <span className="font-mono text-zinc-400">{currentMarginV}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={72}
                  value={Math.min(72, currentMarginV)}
                  onChange={(e) => {
                    const v = `${e.target.value}px`;
                    setStyle({
                      ...ensureBoxDisplay(),
                      marginTop: v,
                      marginBottom: v,
                    });
                  }}
                  className="w-full accent-[var(--m3-primary)]"
                />
              </div>
            </div>

            {/* Pro CSS Box Model */}
            {isPro && (
              <div className="space-y-3 pt-2 border-t border-white/8">
                <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Pro CSS Layout &amp; 4-Side Box
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <FieldLabel>Display</FieldLabel>
                    <SelectInput
                      value={val("display") || "block"}
                      onChange={(v) => setStyle({ display: v })}
                      options={[
                        { label: "Block", value: "block" },
                        { label: "Flex", value: "flex" },
                        { label: "Inline Flex", value: "inline-flex" },
                        { label: "Grid", value: "grid" },
                        { label: "None", value: "none" },
                      ]}
                    />
                  </div>
                  <div><FieldLabel>Width</FieldLabel><TextInput value={val("width")} onChange={(v) => setStyle({ width: v })} /></div>
                  <div><FieldLabel>Height</FieldLabel><TextInput value={val("height")} onChange={(v) => setStyle({ height: v })} /></div>
                  <div><FieldLabel>Max Width</FieldLabel><TextInput value={val("maxWidth")} onChange={(v) => setStyle({ maxWidth: v })} /></div>
                </div>
                <FieldLabel>Padding (Top / Right / Bottom / Left)</FieldLabel>
                <div className="grid grid-cols-4 gap-1.5">
                  <TextInput value={val("paddingTop")} onChange={(v) => setStyle({ paddingTop: v })} placeholder="T" />
                  <TextInput value={val("paddingRight")} onChange={(v) => setStyle({ paddingRight: v })} placeholder="R" />
                  <TextInput value={val("paddingBottom")} onChange={(v) => setStyle({ paddingBottom: v })} placeholder="B" />
                  <TextInput value={val("paddingLeft")} onChange={(v) => setStyle({ paddingLeft: v })} placeholder="L" />
                </div>
                <FieldLabel>Margin (Top / Right / Bottom / Left)</FieldLabel>
                <div className="grid grid-cols-4 gap-1.5">
                  <TextInput value={val("marginTop")} onChange={(v) => setStyle({ marginTop: v })} placeholder="T" />
                  <TextInput value={val("marginRight")} onChange={(v) => setStyle({ marginRight: v })} placeholder="R" />
                  <TextInput value={val("marginBottom")} onChange={(v) => setStyle({ marginBottom: v })} placeholder="B" />
                  <TextInput value={val("marginLeft")} onChange={(v) => setStyle({ marginLeft: v })} placeholder="L" />
                </div>
              </div>
            )}
          </>
        )}

        {/* ================= FONT (TYPOGRAPHY) ================= */}
        {inspectorTab === "type" && (
          <div className="space-y-3.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
              Text Style &amp; Size
            </div>

            <div>
              <FieldLabel>Text Alignment</FieldLabel>
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    { val: "left", icon: <AlignLeft className="w-4 h-4" /> },
                    { val: "center", icon: <AlignCenter className="w-4 h-4" /> },
                    { val: "right", icon: <AlignRight className="w-4 h-4" /> },
                    { val: "justify", icon: <AlignJustify className="w-4 h-4" /> },
                  ] as const
                ).map((a) => (
                  <button
                    key={a.val}
                    type="button"
                    onClick={() => handleTextAlign(a.val)}
                    className={`py-2 rounded-2xl flex items-center justify-center m3-spring ${
                      (val("textAlign") || "left") === a.val ? "m3-tonal" : "m3-elevated text-zinc-300"
                    }`}
                  >
                    {a.icon}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-zinc-300 mb-1">
                <span>Font Size</span>
                <span className="font-mono text-zinc-400">{currentFontSize}px</span>
              </div>
              <input
                type="range"
                min={11}
                max={72}
                value={Math.min(72, Math.max(11, currentFontSize))}
                onChange={(e) => setStyle({ fontSize: `${e.target.value}px` })}
                className="w-full accent-[var(--m3-primary)]"
              />
              <div className="grid grid-cols-5 gap-1 mt-1.5">
                {[
                  { label: "XS", px: "12px" },
                  { label: "Body", px: "16px" },
                  { label: "Sub", px: "22px" },
                  { label: "Title", px: "32px" },
                  { label: "Hero", px: "46px" },
                ].map((sz) => (
                  <button
                    key={sz.label}
                    type="button"
                    onClick={() => setStyle({ fontSize: sz.px })}
                    className={`py-1 rounded-full text-[10px] font-semibold ${
                      val("fontSize") === sz.px ? "m3-tonal" : "m3-elevated text-zinc-300"
                    }`}
                  >
                    {sz.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <FieldLabel>Thickness (Weight)</FieldLabel>
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { label: "Normal", w: "400" },
                  { label: "Medium", w: "500" },
                  { label: "Bold", w: "700" },
                  { label: "Heavy", w: "800" },
                ].map((wt) => (
                  <button
                    key={wt.w}
                    type="button"
                    onClick={() => setStyle({ fontWeight: wt.w })}
                    className={`py-1.5 rounded-full text-[11px] font-semibold ${
                      (val("fontWeight") || "400") === wt.w ? "m3-tonal" : "m3-elevated text-zinc-300"
                    }`}
                  >
                    {wt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <FieldLabel>Text Color</FieldLabel>
              <ColorInput
                value={val("color")}
                onChange={(v) => setStyle({ color: v })}
                placeholder="#f8fafc"
                showSwatches
              />
            </div>

            <div>
              <FieldLabel>Font Family</FieldLabel>
              <SelectInput
                value={val("fontFamily") || "'Plus Jakarta Sans', sans-serif"}
                onChange={(v) => setStyle({ fontFamily: v })}
                options={[
                  { label: "Plus Jakarta Sans (Modern)", value: "'Plus Jakarta Sans', sans-serif" },
                  { label: "Outfit (Bold Display)", value: "'Outfit', sans-serif" },
                  { label: "Inter (Clean UI)", value: "'Inter', sans-serif" },
                  { label: "JetBrains Mono (Code)", value: "'JetBrains Mono', monospace" },
                  { label: "System Default", value: "system-ui, sans-serif" },
                ]}
              />
            </div>

            {isPro && (
              <div className="space-y-2 pt-2 border-t border-white/8">
                <div className="grid grid-cols-2 gap-1.5">
                  <div><FieldLabel>Line Height</FieldLabel><TextInput value={val("lineHeight")} onChange={(v) => setStyle({ lineHeight: v })} placeholder="1.5" /></div>
                  <div><FieldLabel>Letter Spacing</FieldLabel><TextInput value={val("letterSpacing")} onChange={(v) => setStyle({ letterSpacing: v })} placeholder="0em" /></div>
                </div>
                <div><FieldLabel>Text Shadow</FieldLabel><TextInput value={val("textShadow")} onChange={(v) => setStyle({ textShadow: v })} /></div>
              </div>
            )}
          </div>
        )}

        {/* ================= ANIMATE (MOTION) ================= */}
        {inspectorTab === "motion" && (
          <div className="space-y-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                Active Animations ({node.animations.length})
              </span>
              <button
                type="button"
                onClick={triggerCanvasReplay}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full m3-tonal text-[11px] font-semibold m3-spring"
              >
                <Play className="w-3 h-3" />
                Play Again
              </button>
            </div>

            {node.animations.length === 0 ? (
              <div className="p-3 rounded-2xl m3-elevated text-[11px] text-zinc-400">
                No animation yet—pick any 1-click effect below!
              </div>
            ) : (
              <div className="space-y-2">
                {node.animations.map((anim) => {
                  const preset = ANIMATION_PRESETS.find((p) => p.id === anim.presetId);
                  return (
                    <div
                      key={anim.id}
                      className="p-3 rounded-2xl m3-elevated border border-[var(--m3-primary)]/40 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-white">
                          {anim.presetId === "custom-keyframe" ? "Custom Keyframe FX" : preset?.name ?? anim.presetId}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeAnimation(node.id, anim.id)}
                          className="p-1.5 rounded-full text-rose-300 hover:bg-rose-500/15"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        <div>
                          <FieldLabel>When It Plays</FieldLabel>
                          <SelectInput
                            value={anim.trigger}
                            onChange={(v) =>
                              updateAnimation(node.id, anim.id, { trigger: v as AnimationTrigger })
                            }
                            options={[
                              { label: "When Page Loads", value: "mount" },
                              { label: "When Hovered", value: "hover" },
                              { label: "When Clicked", value: "tap" },
                              { label: "When Scrolled Into View", value: "scroll" },
                              { label: "Loop Forever", value: "loop" },
                            ]}
                          />
                        </div>
                        <div>
                          <FieldLabel>Speed (ms)</FieldLabel>
                          <TextInput
                            value={String(anim.durationMs)}
                            onChange={(v) =>
                              updateAnimation(node.id, anim.id, { durationMs: Number(v) || 300 })
                            }
                          />
                        </div>
                      </div>

                      {isPro && (
                        <div className="grid grid-cols-2 gap-1.5">
                          <div>
                            <FieldLabel>Easing</FieldLabel>
                            <SelectInput
                              value={anim.easing}
                              onChange={(v) => updateAnimation(node.id, anim.id, { easing: v })}
                              options={EASING_PRESETS.map((e) => ({ label: e.label, value: e.value }))}
                            />
                          </div>
                          <div>
                            <FieldLabel>Delay (ms)</FieldLabel>
                            <TextInput
                              value={String(anim.delayMs)}
                              onChange={(v) =>
                                updateAnimation(node.id, anim.id, { delayMs: Number(v) || 0 })
                              }
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <div className={`grid gap-1 p-1 rounded-full bg-black/30 border border-white/10 ${isPro ? "grid-cols-3" : "grid-cols-2"}`}>
              <button
                type="button"
                onClick={() => setMotionView("recipes")}
                className={`py-1.5 rounded-full text-[11px] font-semibold m3-spring ${
                  motionView === "recipes" ? "m3-primary-btn" : "text-zinc-400"
                }`}
              >
                Quick Effects
              </button>
              <button
                type="button"
                onClick={() => setMotionView("presets")}
                className={`py-1.5 rounded-full text-[11px] font-semibold m3-spring ${
                  motionView === "presets" ? "m3-primary-btn" : "text-zinc-400"
                }`}
              >
                27 Presets
              </button>
              {isPro && (
                <button
                  type="button"
                  onClick={() => setMotionView("custom")}
                  className={`py-1.5 rounded-full text-[11px] font-semibold m3-spring ${
                    motionView === "custom" ? "m3-primary-btn" : "text-zinc-400"
                  }`}
                >
                  Keyframes
                </button>
              )}
            </div>

            {motionView === "recipes" && (
              <div className="grid grid-cols-1 gap-2">
                {MOTION_FX_RECIPES.map((fx) => (
                  <button
                    key={fx.id}
                    type="button"
                    onClick={() => {
                      addAnimation(node.id, fx.binding);
                      triggerCanvasReplay();
                    }}
                    className="group p-3 rounded-2xl m3-elevated hover:brightness-125 text-left m3-spring flex items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-white">{fx.name}</span>
                        <span className="px-2 py-0.5 rounded-full m3-tonal text-[10px] font-semibold">
                          {fx.badge}
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-400 mt-0.5">{fx.description}</p>
                    </div>
                    <Plus className="w-4 h-4 shrink-0 text-zinc-400 group-hover:text-white group-hover:rotate-90 m3-spring" />
                  </button>
                ))}
              </div>
            )}

            {motionView === "custom" && isPro && (
              <div className="p-3 rounded-2xl m3-elevated space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-white">
                  <SlidersHorizontal className="w-3.5 h-3.5" style={{ color: "var(--m3-primary)" }} />
                  Custom Keyframe Builder
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <FieldLabel>Trigger</FieldLabel>
                    <SelectInput
                      value={customTrigger}
                      onChange={(v) => setCustomTrigger(v as AnimationTrigger)}
                      options={[
                        { label: "On Load", value: "mount" },
                        { label: "On Hover", value: "hover" },
                        { label: "On Tap", value: "tap" },
                        { label: "On Scroll", value: "scroll" },
                        { label: "Infinite Loop", value: "loop" },
                      ]}
                    />
                  </div>
                  <div>
                    <FieldLabel>Easing Curve</FieldLabel>
                    <SelectInput
                      value={customEasing}
                      onChange={setCustomEasing}
                      options={EASING_PRESETS.map((e) => ({ label: e.label, value: e.value }))}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <div className="flex justify-between text-[10px] text-zinc-400"><span>From Y</span><span>{customSpec.fromY ?? 0}px</span></div>
                    <input type="range" min={-80} max={80} value={customSpec.fromY ?? 0} onChange={(e) => setCustomSpec({ ...customSpec, fromY: Number(e.target.value) })} className="w-full accent-[var(--m3-primary)]" />
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] text-zinc-400"><span>To Y</span><span>{customSpec.toY ?? 0}px</span></div>
                    <input type="range" min={-80} max={80} value={customSpec.toY ?? 0} onChange={(e) => setCustomSpec({ ...customSpec, toY: Number(e.target.value) })} className="w-full accent-[var(--m3-primary)]" />
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] text-zinc-400"><span>From Scale</span><span>{customSpec.fromScale ?? 1}</span></div>
                    <input type="range" min={0.5} max={1.5} step={0.05} value={customSpec.fromScale ?? 1} onChange={(e) => setCustomSpec({ ...customSpec, fromScale: Number(e.target.value) })} className="w-full accent-[var(--m3-primary)]" />
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] text-zinc-400"><span>To Scale</span><span>{customSpec.toScale ?? 1}</span></div>
                    <input type="range" min={0.5} max={1.5} step={0.05} value={customSpec.toScale ?? 1} onChange={(e) => setCustomSpec({ ...customSpec, toScale: Number(e.target.value) })} className="w-full accent-[var(--m3-primary)]" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div><FieldLabel>Duration (ms)</FieldLabel><TextInput value={String(customDuration)} onChange={(v) => setCustomDuration(Number(v) || 500)} /></div>
                  <div><FieldLabel>Delay (ms)</FieldLabel><TextInput value={String(customDelay)} onChange={(v) => setCustomDelay(Number(v) || 0)} /></div>
                </div>
                <button type="button" onClick={handleAddCustomKeyframe} className="w-full py-2 rounded-full m3-primary-btn text-xs">
                  Apply Custom Keyframe FX
                </button>
              </div>
            )}

            {motionView === "presets" && (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-1">
                  {(["all", "entrance", "hover", "tap", "loop", "scroll"] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setAnimFilter(cat)}
                      className={`px-2.5 py-1 rounded-full text-[10px] font-semibold capitalize m3-spring ${
                        animFilter === cat ? "m3-primary-btn" : "m3-elevated text-zinc-400 hover:text-zinc-100"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-1.5 max-h-72 overflow-y-auto pr-1">
                  {filteredPresets.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        addAnimation(node.id, {
                          presetId: preset.id,
                          trigger: preset.category === "entrance" ? "mount" : preset.category,
                          durationMs: preset.defaultDurationMs,
                          delayMs: preset.defaultDelayMs,
                          easing: preset.defaultEasing,
                          iterationCount: preset.defaultIterationCount,
                        });
                        triggerCanvasReplay();
                      }}
                      className="group relative overflow-hidden flex items-center justify-between gap-2.5 p-2.5 rounded-2xl m3-elevated hover:brightness-125 text-left m3-spring"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-8 h-8 rounded-xl bg-black/25 overflow-hidden shrink-0 flex items-center justify-center">
                          <span
                            className="w-5 h-5 rounded-lg m3-tonal flex items-center justify-center text-[9px] font-bold"
                            style={{
                              animation: `wt-${preset.id} ${Math.min(preset.defaultDurationMs, 2200)}ms ${preset.defaultEasing} infinite`,
                            }}
                          >
                            FX
                          </span>
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-zinc-100">{preset.name}</div>
                          <div className="text-[10px] text-zinc-400 truncate">{preset.description}</div>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-white/5 text-[10px] text-zinc-300 capitalize shrink-0">
                        {preset.category}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================= TEXT & VISIBILITY (CONTENT) ================= */}
        {inspectorTab === "content" && (
          <div className="space-y-3.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
              Text, Links &amp; Visibility
            </div>

            <div>
              <FieldLabel>Label Name (for your Layers list)</FieldLabel>
              <TextInput value={node.name} onChange={(v) => updateNodeMeta(node.id, { name: v })} />
            </div>

            {node.tagName !== "img" && node.tagName !== "hr" && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <FieldLabel>Text Content (Press Enter for new line)</FieldLabel>
                  <span className="text-[10px] text-zinc-500">or double-click on canvas</span>
                </div>
                <textarea
                  rows={4}
                  value={node.textContent ?? ""}
                  onChange={(e) => updateNodeMeta(node.id, { textContent: e.target.value })}
                  placeholder="Type text here..."
                  className="w-full px-3 py-2 rounded-2xl bg-black/25 border border-white/10 focus:border-[var(--m3-primary)] focus:outline-none text-xs text-zinc-100"
                />
                {node.sourceMeta?.tsxMeta?.isDynamicText && (
                  <p className="text-[10px] text-amber-300">
                    Dynamic React data detected — kept safe on GitHub push.
                  </p>
                )}
                <div className="flex flex-wrap gap-1">
                  {["{{time}}", "{{date}}", "{{day}}", "{{year}}"].map((formula) => (
                    <button
                      key={formula}
                      type="button"
                      onClick={() =>
                        updateNodeMeta(node.id, {
                          textContent: `${node.textContent ? `${node.textContent} ` : ""}${formula}`,
                        })
                      }
                      className="px-2 py-0.5 rounded-full m3-elevated text-[10px] font-mono text-zinc-300 hover:brightness-125"
                    >
                      +{formula}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {(node.tagName === "a" || node.tagName === "button") && (
              <div>
                <FieldLabel>Click Link URL (optional)</FieldLabel>
                <TextInput
                  value={node.attributes?.href ?? ""}
                  onChange={(v) =>
                    updateNodeMeta(node.id, {
                      attributes: { ...(node.attributes ?? {}), href: v },
                    })
                  }
                  placeholder="https://..."
                />
              </div>
            )}

            {node.tagName === "img" && (
              <>
                <div>
                  <FieldLabel>Image Link (URL)</FieldLabel>
                  <TextInput
                    value={node.attributes?.src ?? ""}
                    onChange={(v) =>
                      updateNodeMeta(node.id, {
                        attributes: { ...(node.attributes ?? {}), src: v },
                      })
                    }
                    placeholder="https://..."
                  />
                </div>
                <div>
                  <FieldLabel>Description (Alt Text)</FieldLabel>
                  <TextInput
                    value={node.attributes?.alt ?? ""}
                    onChange={(v) =>
                      updateNodeMeta(node.id, {
                        attributes: { ...(node.attributes ?? {}), alt: v },
                      })
                    }
                    placeholder="Image description"
                  />
                </div>
              </>
            )}

            <div className="pt-2 border-t border-white/8 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                Show or Hide on Devices
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(["desktop", "tablet", "mobile"] as Breakpoint[]).map((bp) => {
                  const isHidden = node.hiddenOn?.includes(bp) ?? false;
                  return (
                    <button
                      key={bp}
                      type="button"
                      onClick={() => toggleBreakpointVisibility(bp)}
                      className={`py-2 rounded-full text-[11px] font-semibold capitalize m3-spring ${
                        isHidden
                          ? "bg-rose-500/20 border border-rose-500/40 text-rose-200"
                          : "bg-emerald-500/15 border border-emerald-500/30 text-emerald-200"
                      }`}
                    >
                      {bp === "desktop" ? "PC" : bp === "tablet" ? "Tab" : "Mobile"}: {isHidden ? "Hidden" : "Shown"}
                    </button>
                  );
                })}
              </div>
            </div>

            {isPro && (
              <div className="pt-2 border-t border-white/8 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Global Design Tokens (CSS Vars)
                </div>
                <div className="space-y-1.5">
                  {Object.entries(project.tokens ?? {}).map(([k, v]) => (
                    <div key={k} className="flex items-center gap-1.5">
                      <span className="text-[10px] font-mono text-zinc-300 truncate w-24 shrink-0">
                        {k}
                      </span>
                      <input
                        type="text"
                        value={v}
                        onChange={(e) => setDesignToken(k, e.target.value)}
                        className="flex-1 px-2 py-1 rounded-lg bg-black/25 border border-white/10 text-[11px] font-mono text-zinc-100"
                      />
                      <button
                        type="button"
                        onClick={() => deleteDesignToken(k)}
                        className="p-1 rounded-full text-rose-300 hover:bg-rose-500/15"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={newTokenKey}
                    onChange={(e) => setNewTokenKey(e.target.value)}
                    placeholder="--wt-accent"
                    className="w-24 px-2 py-1 rounded-lg bg-black/25 border border-white/10 text-[11px] font-mono"
                  />
                  <input
                    type="text"
                    value={newTokenVal}
                    onChange={(e) => setNewTokenVal(e.target.value)}
                    placeholder="#6366f1"
                    className="flex-1 px-2 py-1 rounded-lg bg-black/25 border border-white/10 text-[11px] font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (newTokenKey.trim()) setDesignToken(newTokenKey.trim(), newTokenVal.trim());
                    }}
                    className="px-2.5 py-1 rounded-full m3-tonal text-[10px] font-semibold"
                  >
                    Add
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
