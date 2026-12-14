import React, { useMemo, useState } from "react";
import {
  Layers,
  Layout,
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
  { id: "paint", label: "Paint", icon: <Palette className="w-3.5 h-3.5" /> },
  { id: "layout", label: "Layout", icon: <Layout className="w-3.5 h-3.5" /> },
  { id: "type", label: "Type", icon: <TypeIcon className="w-3.5 h-3.5" /> },
  { id: "motion", label: "Motion", icon: <Sparkles className="w-3.5 h-3.5" /> },
  { id: "content", label: "Node", icon: <Layers className="w-3.5 h-3.5" /> },
];

const GRADIENT_PRESETS = [
  { label: "Indigo Cyan", val: "linear-gradient(135deg, #6366f1 0%, #8b5cf6 50%, #06b6d4 100%)" },
  { label: "Sunset", val: "linear-gradient(135deg, #f43f5e 0%, #fb923c 100%)" },
  { label: "Emerald", val: "linear-gradient(135deg, #10b981 0%, #06b6d4 100%)" },
  { label: "Obsidian Glass", val: "linear-gradient(160deg, rgba(30,41,59,0.85) 0%, rgba(15,23,42,0.92) 100%)" },
];

const SHADOW_PRESETS = [
  { label: "None", val: "none" },
  { label: "Soft", val: "0 8px 24px rgba(0, 0, 0, 0.25)" },
  { label: "Elevated", val: "0 18px 44px rgba(0, 0, 0, 0.45)" },
  { label: "Indigo Glow", val: "0 12px 34px rgba(99, 102, 241, 0.45)" },
  { label: "Cyan Glow", val: "0 12px 34px rgba(34, 211, 238, 0.4)" },
];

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
}: {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
}) {
  const safeHex = /^#[0-9a-fA-F]{6}$/.test(value) ? value : "#8b93ff";
  return (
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
  );
}

export const InspectorPanel: React.FC = () => {
  const project = useStudioStore((s) => s.project);
  const activePageId = useStudioStore((s) => s.activePageId);
  const selectedNodeId = useStudioStore((s) => s.selectedNodeId);
  const breakpoint = useStudioStore((s) => s.breakpoint);
  const elementState = useStudioStore((s) => s.elementState);
  const inspectorTab = useStudioStore((s) => s.inspectorTab);
  const setElementState = useStudioStore((s) => s.setElementState);
  const setInspectorTab = useStudioStore((s) => s.setInspectorTab);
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

  // Custom keyframe builder state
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
      <div className="h-full flex items-center justify-center p-6 text-center text-xs text-zinc-500">
        Select any button, tile, section, or text element on the canvas to customize it.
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

  const blurMatch = val("backdropFilter").match(/blur\((\d+)/);
  const currentBlur = blurMatch ? Number(blurMatch[1]) : 0;

  const toggleBreakpointVisibility = (bp: Breakpoint) => {
    const prev = node.hiddenOn ?? [];
    const next = prev.includes(bp) ? prev.filter((x) => x !== bp) : [...prev, bp];
    updateNodeMeta(node.id, { hiddenOn: next.length > 0 ? next : undefined });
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

  return (
    <div className="flex flex-col h-full text-zinc-100">
      <style>{previewKeyframesCss}</style>

      {/* Expressive Header */}
      <div className="p-3.5 border-b border-white/8 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-bold text-white truncate">{node.name}</div>
            <div className="text-[10px] text-zinc-400 font-mono">
              &lt;{node.tagName}&gt; · {node.type}
            </div>
          </div>
          {(breakpoint !== "desktop" || elementState !== "default") && directOverrideCount > 0 && (
            <button
              type="button"
              onClick={() => clearNodeBreakpointState(node.id, breakpoint, elementState)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-[10px] font-semibold m3-spring shrink-0"
              title="Reset overrides for this breakpoint & state"
            >
              <RotateCcw className="w-3 h-3" />
              Reset ({directOverrideCount})
            </button>
          )}
        </div>

        {/* M3 Expressive Segmented State Switcher */}
        <div className="grid grid-cols-4 gap-1 p-1 rounded-full bg-black/30 border border-white/10">
          {(["default", "hover", "active", "focus"] as ElementState[]).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setElementState(st)}
              className={`py-1 rounded-full text-[11px] font-semibold capitalize m3-spring ${
                elementState === st
                  ? "m3-primary-btn shadow"
                  : "text-zinc-400 hover:text-zinc-100"
              }`}
            >
              {st === "default" ? "Normal" : `:${st}`}
            </button>
          ))}
        </div>

        {/* M3 Expressive Tab Chips */}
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
        {inspectorTab === "paint" && (
          <>
            <div className="space-y-2.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                Background & Gradient
              </div>
              <div>
                <FieldLabel>Background Color</FieldLabel>
                <ColorInput
                  value={val("backgroundColor")}
                  onChange={(v) => setStyle({ backgroundColor: v })}
                  placeholder="transparent or rgba(...)"
                />
              </div>

              <div>
                <FieldLabel>Quick Gradients</FieldLabel>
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
              </div>

              <div className="p-3 rounded-2xl m3-elevated space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-zinc-200">Custom Gradient</span>
                  {val("backgroundImage") && (
                    <button
                      type="button"
                      onClick={() => setStyle({ backgroundImage: "" })}
                      className="text-[10px] text-rose-400 hover:underline"
                    >
                      Clear
                    </button>
                  )}
                </div>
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
                  className="w-full py-1.5 rounded-full m3-tonal hover:brightness-110 text-[11px] font-semibold m3-spring"
                >
                  Apply Linear Gradient
                </button>
              </div>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-white/8">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Glassmorphism & Surface
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setStyle({
                      backgroundColor: "rgba(30, 41, 59, 0.52)",
                      backdropFilter: "blur(18px)",
                      borderTopWidth: "1px",
                      borderRightWidth: "1px",
                      borderBottomWidth: "1px",
                      borderLeftWidth: "1px",
                      borderStyle: "solid",
                      borderColor: "rgba(255, 255, 255, 0.2)",
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full m3-tonal text-[10px] font-semibold m3-spring"
                >
                  <Wand2 className="w-3 h-3" />
                  1-Click Glass
                </button>
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
                  <span>Backdrop Blur</span>
                  <span className="font-mono text-zinc-200">{currentBlur}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={40}
                  value={currentBlur}
                  onChange={(e) => {
                    const px = Number(e.target.value);
                    setStyle({ backdropFilter: px === 0 ? "" : `blur(${px}px)` });
                  }}
                  className="w-full accent-[var(--m3-primary)]"
                />
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
                  <span>Opacity</span>
                  <span className="font-mono text-zinc-200">{val("opacity") || "1"}</span>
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

            <div className="space-y-2.5 pt-2 border-t border-white/8">
              <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                Borders & Corners
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <div>
                  <FieldLabel>Width</FieldLabel>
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
                  <FieldLabel>All Radius</FieldLabel>
                  <TextInput
                    value={val("borderTopLeftRadius")}
                    onChange={(v) =>
                      setStyle({
                        borderTopLeftRadius: v,
                        borderTopRightRadius: v,
                        borderBottomRightRadius: v,
                        borderBottomLeftRadius: v,
                      })
                    }
                    placeholder="16px"
                  />
                </div>
              </div>
              <div>
                <FieldLabel>Border Color</FieldLabel>
                <ColorInput
                  value={val("borderColor")}
                  onChange={(v) => setStyle({ borderColor: v })}
                  placeholder="rgba(255,255,255,0.2)"
                />
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                <div>
                  <FieldLabel>TL</FieldLabel>
                  <TextInput value={val("borderTopLeftRadius")} onChange={(v) => setStyle({ borderTopLeftRadius: v })} placeholder="0px" />
                </div>
                <div>
                  <FieldLabel>TR</FieldLabel>
                  <TextInput value={val("borderTopRightRadius")} onChange={(v) => setStyle({ borderTopRightRadius: v })} placeholder="0px" />
                </div>
                <div>
                  <FieldLabel>BR</FieldLabel>
                  <TextInput value={val("borderBottomRightRadius")} onChange={(v) => setStyle({ borderBottomRightRadius: v })} placeholder="0px" />
                </div>
                <div>
                  <FieldLabel>BL</FieldLabel>
                  <TextInput value={val("borderBottomLeftRadius")} onChange={(v) => setStyle({ borderBottomLeftRadius: v })} placeholder="0px" />
                </div>
              </div>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-white/8">
              <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                Shadow & Transform
              </div>
              <div className="flex flex-wrap gap-1.5">
                {SHADOW_PRESETS.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => setStyle({ boxShadow: s.val })}
                    className="px-2.5 py-1 rounded-full m3-elevated hover:brightness-125 text-[10px] font-medium text-zinc-200 m3-spring"
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              <div>
                <FieldLabel>Box Shadow</FieldLabel>
                <TextInput
                  value={val("boxShadow")}
                  onChange={(v) => setStyle({ boxShadow: v })}
                  placeholder="0 12px 32px rgba(0,0,0,0.4)"
                />
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <FieldLabel>Transform</FieldLabel>
                  <TextInput value={val("transform")} onChange={(v) => setStyle({ transform: v })} placeholder="scale(1.03)" />
                </div>
                <div>
                  <FieldLabel>Filter</FieldLabel>
                  <TextInput value={val("filter")} onChange={(v) => setStyle({ filter: v })} placeholder="brightness(1.1)" />
                </div>
              </div>
            </div>
          </>
        )}

        {inspectorTab === "layout" && (
          <>
            <div className="space-y-2.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                Display & Flow ({breakpoint})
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
                      { label: "Inline Block", value: "inline-block" },
                      { label: "None", value: "none" },
                    ]}
                  />
                </div>
                <div>
                  <FieldLabel>Gap</FieldLabel>
                  <TextInput value={val("gap")} onChange={(v) => setStyle({ gap: v })} placeholder="16px" />
                </div>
              </div>

              {(val("display") === "flex" || val("display") === "inline-flex") && (
                <div className="grid grid-cols-2 gap-1.5 p-3 rounded-2xl m3-elevated">
                  <div>
                    <FieldLabel>Direction</FieldLabel>
                    <SelectInput
                      value={val("flexDirection") || "row"}
                      onChange={(v) => setStyle({ flexDirection: v })}
                      options={[
                        { label: "Row", value: "row" },
                        { label: "Column", value: "column" },
                        { label: "Row Reverse", value: "row-reverse" },
                        { label: "Col Reverse", value: "column-reverse" },
                      ]}
                    />
                  </div>
                  <div>
                    <FieldLabel>Wrap</FieldLabel>
                    <SelectInput
                      value={val("flexWrap") || "nowrap"}
                      onChange={(v) => setStyle({ flexWrap: v })}
                      options={[
                        { label: "No Wrap", value: "nowrap" },
                        { label: "Wrap", value: "wrap" },
                      ]}
                    />
                  </div>
                  <div>
                    <FieldLabel>Justify</FieldLabel>
                    <SelectInput
                      value={val("justifyContent") || "flex-start"}
                      onChange={(v) => setStyle({ justifyContent: v })}
                      options={[
                        { label: "Start", value: "flex-start" },
                        { label: "Center", value: "center" },
                        { label: "End", value: "flex-end" },
                        { label: "Between", value: "space-between" },
                        { label: "Around", value: "space-around" },
                      ]}
                    />
                  </div>
                  <div>
                    <FieldLabel>Align Items</FieldLabel>
                    <SelectInput
                      value={val("alignItems") || "stretch"}
                      onChange={(v) => setStyle({ alignItems: v })}
                      options={[
                        { label: "Stretch", value: "stretch" },
                        { label: "Start", value: "flex-start" },
                        { label: "Center", value: "center" },
                        { label: "End", value: "flex-end" },
                      ]}
                    />
                  </div>
                </div>
              )}

              {val("display") === "grid" && (
                <div className="p-3 rounded-2xl m3-elevated space-y-2">
                  <FieldLabel>Grid Columns</FieldLabel>
                  <div className="grid grid-cols-4 gap-1">
                    {[1, 2, 3, 4].map((cols) => (
                      <button
                        key={cols}
                        type="button"
                        onClick={() =>
                          setStyle({ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` })
                        }
                        className={`py-1.5 rounded-full text-[11px] font-semibold m3-spring ${
                          val("gridTemplateColumns") === `repeat(${cols}, minmax(0, 1fr))`
                            ? "m3-tonal"
                            : "bg-black/25 text-zinc-400"
                        }`}
                      >
                        {cols} Col
                      </button>
                    ))}
                  </div>
                  <TextInput
                    value={val("gridTemplateColumns")}
                    onChange={(v) => setStyle({ gridTemplateColumns: v })}
                    placeholder="repeat(3, minmax(0, 1fr))"
                  />
                </div>
              )}
            </div>

            <div className="space-y-2 pt-2 border-t border-white/8">
              <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                Sizing & Position
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <FieldLabel>Width</FieldLabel>
                  <TextInput value={val("width")} onChange={(v) => setStyle({ width: v })} placeholder="auto / 100%" />
                </div>
                <div>
                  <FieldLabel>Height</FieldLabel>
                  <TextInput value={val("height")} onChange={(v) => setStyle({ height: v })} placeholder="auto / 200px" />
                </div>
                <div>
                  <FieldLabel>Max Width</FieldLabel>
                  <TextInput value={val("maxWidth")} onChange={(v) => setStyle({ maxWidth: v })} placeholder="1200px" />
                </div>
                <div>
                  <FieldLabel>Position</FieldLabel>
                  <SelectInput
                    value={val("position") || "static"}
                    onChange={(v) => setStyle({ position: v })}
                    options={[
                      { label: "Static", value: "static" },
                      { label: "Relative", value: "relative" },
                      { label: "Absolute", value: "absolute" },
                      { label: "Sticky", value: "sticky" },
                    ]}
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-white/8">
              <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                Padding (Inner)
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                <div><FieldLabel>Top</FieldLabel><TextInput value={val("paddingTop")} onChange={(v) => setStyle({ paddingTop: v })} placeholder="0px" /></div>
                <div><FieldLabel>Right</FieldLabel><TextInput value={val("paddingRight")} onChange={(v) => setStyle({ paddingRight: v })} placeholder="0px" /></div>
                <div><FieldLabel>Bottom</FieldLabel><TextInput value={val("paddingBottom")} onChange={(v) => setStyle({ paddingBottom: v })} placeholder="0px" /></div>
                <div><FieldLabel>Left</FieldLabel><TextInput value={val("paddingLeft")} onChange={(v) => setStyle({ paddingLeft: v })} placeholder="0px" /></div>
              </div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 pt-1">
                Margin (Outer)
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                <div><FieldLabel>Top</FieldLabel><TextInput value={val("marginTop")} onChange={(v) => setStyle({ marginTop: v })} placeholder="0px" /></div>
                <div><FieldLabel>Right</FieldLabel><TextInput value={val("marginRight")} onChange={(v) => setStyle({ marginRight: v })} placeholder="0px" /></div>
                <div><FieldLabel>Bottom</FieldLabel><TextInput value={val("marginBottom")} onChange={(v) => setStyle({ marginBottom: v })} placeholder="0px" /></div>
                <div><FieldLabel>Left</FieldLabel><TextInput value={val("marginLeft")} onChange={(v) => setStyle({ marginLeft: v })} placeholder="0px" /></div>
              </div>
            </div>
          </>
        )}

        {inspectorTab === "type" && (
          <div className="space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
              Typography
            </div>
            <div>
              <FieldLabel>Font Family</FieldLabel>
              <SelectInput
                value={val("fontFamily") || "'Plus Jakarta Sans', sans-serif"}
                onChange={(v) => setStyle({ fontFamily: v })}
                options={[
                  { label: "Plus Jakarta Sans", value: "'Plus Jakarta Sans', sans-serif" },
                  { label: "Outfit (Expressive Display)", value: "'Outfit', sans-serif" },
                  { label: "Inter (Clean UI)", value: "'Inter', sans-serif" },
                  { label: "JetBrains Mono", value: "'JetBrains Mono', monospace" },
                  { label: "System Default", value: "system-ui, sans-serif" },
                ]}
              />
            </div>
            <div>
              <FieldLabel>Text Color</FieldLabel>
              <ColorInput value={val("color")} onChange={(v) => setStyle({ color: v })} placeholder="#f8fafc" />
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <div><FieldLabel>Size</FieldLabel><TextInput value={val("fontSize")} onChange={(v) => setStyle({ fontSize: v })} placeholder="16px" /></div>
              <div>
                <FieldLabel>Weight</FieldLabel>
                <SelectInput
                  value={val("fontWeight") || "400"}
                  onChange={(v) => setStyle({ fontWeight: v })}
                  options={[
                    { label: "Regular (400)", value: "400" },
                    { label: "Medium (500)", value: "500" },
                    { label: "SemiBold (600)", value: "600" },
                    { label: "Bold (700)", value: "700" },
                    { label: "ExtraBold (800)", value: "800" },
                  ]}
                />
              </div>
              <div><FieldLabel>Line Height</FieldLabel><TextInput value={val("lineHeight")} onChange={(v) => setStyle({ lineHeight: v })} placeholder="1.5" /></div>
              <div><FieldLabel>Letter Spacing</FieldLabel><TextInput value={val("letterSpacing")} onChange={(v) => setStyle({ letterSpacing: v })} placeholder="0em" /></div>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <div>
                <FieldLabel>Align</FieldLabel>
                <SelectInput
                  value={val("textAlign") || "left"}
                  onChange={(v) => setStyle({ textAlign: v })}
                  options={[
                    { label: "Left", value: "left" },
                    { label: "Center", value: "center" },
                    { label: "Right", value: "right" },
                    { label: "Justify", value: "justify" },
                  ]}
                />
              </div>
              <div>
                <FieldLabel>Transform</FieldLabel>
                <SelectInput
                  value={val("textTransform") || "none"}
                  onChange={(v) => setStyle({ textTransform: v })}
                  options={[
                    { label: "None", value: "none" },
                    { label: "Uppercase", value: "uppercase" },
                    { label: "Capitalize", value: "capitalize" },
                    { label: "Lowercase", value: "lowercase" },
                  ]}
                />
              </div>
            </div>
            <div>
              <FieldLabel>Text Shadow</FieldLabel>
              <TextInput value={val("textShadow")} onChange={(v) => setStyle({ textShadow: v })} placeholder="0 2px 10px rgba(0,0,0,0.5)" />
            </div>
          </div>
        )}

        {inspectorTab === "motion" && (
          <div className="space-y-3.5">
            {/* Attached Animations + Live Replay */}
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                Attached Motion ({node.animations.length})
              </span>
              <button
                type="button"
                onClick={triggerCanvasReplay}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full m3-tonal text-[11px] font-semibold m3-spring"
              >
                <Play className="w-3 h-3" />
                Test FX
              </button>
            </div>

            {node.animations.length === 0 ? (
              <div className="p-3 rounded-2xl m3-elevated text-[11px] text-zinc-400">
                No motion yet. Add a 1-click FX recipe, pick from 27 presets, or craft custom keyframes below!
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
                          <FieldLabel>Trigger</FieldLabel>
                          <SelectInput
                            value={anim.trigger}
                            onChange={(v) =>
                              updateAnimation(node.id, anim.id, { trigger: v as AnimationTrigger })
                            }
                            options={[
                              { label: "On Load", value: "mount" },
                              { label: "On Hover", value: "hover" },
                              { label: "On Tap/Click", value: "tap" },
                              { label: "On Scroll", value: "scroll" },
                              { label: "Loop", value: "loop" },
                            ]}
                          />
                        </div>
                        <div>
                          <FieldLabel>Easing</FieldLabel>
                          <SelectInput
                            value={anim.easing}
                            onChange={(v) => updateAnimation(node.id, anim.id, { easing: v })}
                            options={EASING_PRESETS.map((e) => ({ label: e.label, value: e.value }))}
                          />
                        </div>
                        <div>
                          <FieldLabel>Duration (ms)</FieldLabel>
                          <TextInput
                            value={String(anim.durationMs)}
                            onChange={(v) =>
                              updateAnimation(node.id, anim.id, { durationMs: Number(v) || 300 })
                            }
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

                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[11px] text-zinc-400">Repeat</span>
                        <div className="flex gap-1">
                          {([1, 2, "infinite"] as const).map((it) => (
                            <button
                              key={String(it)}
                              type="button"
                              onClick={() => updateAnimation(node.id, anim.id, { iterationCount: it })}
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold m3-spring ${
                                anim.iterationCount === it
                                  ? "m3-tonal"
                                  : "bg-black/25 text-zinc-400"
                              }`}
                            >
                              {it === "infinite" ? "Infinite" : `${it}x`}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Motion Studio Mode Switcher */}
            <div className="grid grid-cols-3 gap-1 p-1 rounded-full bg-black/30 border border-white/10">
              {(
                [
                  { id: "recipes", label: "FX Recipes" },
                  { id: "custom", label: "Keyframes" },
                  { id: "presets", label: "27 Presets" },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMotionView(m.id)}
                  className={`py-1.5 rounded-full text-[11px] font-semibold m3-spring ${
                    motionView === m.id ? "m3-primary-btn" : "text-zinc-400 hover:text-zinc-100"
                  }`}
                >
                  {m.label}
                </button>
              ))}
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

            {motionView === "custom" && (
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
                    <div className="flex justify-between text-[10px] text-zinc-400">
                      <span>From Y</span>
                      <span>{customSpec.fromY ?? 0}px</span>
                    </div>
                    <input
                      type="range"
                      min={-80}
                      max={80}
                      value={customSpec.fromY ?? 0}
                      onChange={(e) => setCustomSpec({ ...customSpec, fromY: Number(e.target.value) })}
                      className="w-full accent-[var(--m3-primary)]"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] text-zinc-400">
                      <span>To Y</span>
                      <span>{customSpec.toY ?? 0}px</span>
                    </div>
                    <input
                      type="range"
                      min={-80}
                      max={80}
                      value={customSpec.toY ?? 0}
                      onChange={(e) => setCustomSpec({ ...customSpec, toY: Number(e.target.value) })}
                      className="w-full accent-[var(--m3-primary)]"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] text-zinc-400">
                      <span>From Scale</span>
                      <span>{customSpec.fromScale ?? 1}</span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={1.5}
                      step={0.05}
                      value={customSpec.fromScale ?? 1}
                      onChange={(e) => setCustomSpec({ ...customSpec, fromScale: Number(e.target.value) })}
                      className="w-full accent-[var(--m3-primary)]"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] text-zinc-400">
                      <span>To Scale</span>
                      <span>{customSpec.toScale ?? 1}</span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={1.5}
                      step={0.05}
                      value={customSpec.toScale ?? 1}
                      onChange={(e) => setCustomSpec({ ...customSpec, toScale: Number(e.target.value) })}
                      className="w-full accent-[var(--m3-primary)]"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] text-zinc-400">
                      <span>3D Tilt X</span>
                      <span>{customSpec.toRotateX ?? 0}°</span>
                    </div>
                    <input
                      type="range"
                      min={-25}
                      max={25}
                      value={customSpec.toRotateX ?? 0}
                      onChange={(e) => setCustomSpec({ ...customSpec, toRotateX: Number(e.target.value) })}
                      className="w-full accent-[var(--m3-primary)]"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] text-zinc-400">
                      <span>3D Tilt Y</span>
                      <span>{customSpec.toRotateY ?? 0}°</span>
                    </div>
                    <input
                      type="range"
                      min={-25}
                      max={25}
                      value={customSpec.toRotateY ?? 0}
                      onChange={(e) => setCustomSpec({ ...customSpec, toRotateY: Number(e.target.value) })}
                      className="w-full accent-[var(--m3-primary)]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <FieldLabel>Duration (ms)</FieldLabel>
                    <TextInput value={String(customDuration)} onChange={(v) => setCustomDuration(Number(v) || 500)} />
                  </div>
                  <div>
                    <FieldLabel>Delay (ms)</FieldLabel>
                    <TextInput value={String(customDelay)} onChange={(v) => setCustomDelay(Number(v) || 0)} />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleAddCustomKeyframe}
                  className="w-full py-2 rounded-full m3-primary-btn text-xs shadow-md"
                >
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
                        animFilter === cat
                          ? "m3-primary-btn"
                          : "m3-elevated text-zinc-400 hover:text-zinc-100"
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

        {inspectorTab === "content" && (
          <div className="space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
              Element Content & Visibility
            </div>
            <div>
              <FieldLabel>Layer Name</FieldLabel>
              <TextInput value={node.name} onChange={(v) => updateNodeMeta(node.id, { name: v })} />
            </div>

            {node.tagName !== "img" && node.tagName !== "hr" && (
              <div className="space-y-1.5">
                <FieldLabel>Text Content</FieldLabel>
                <textarea
                  rows={3}
                  value={node.textContent ?? ""}
                  onChange={(e) => updateNodeMeta(node.id, { textContent: e.target.value })}
                  placeholder="Enter text or {{time}}..."
                  className="w-full px-3 py-2 rounded-2xl bg-black/25 border border-white/10 focus:border-[var(--m3-primary)] focus:outline-none text-xs text-zinc-100"
                />
                {node.sourceMeta?.tsxMeta?.isDynamicText && (
                  <p className="text-[10px] text-amber-300">
                    Dynamic JSX expression detected — kept intact on GitHub push.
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
                <FieldLabel>Link URL (href)</FieldLabel>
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
                  <FieldLabel>Image Source (src)</FieldLabel>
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
                  <FieldLabel>Alt Text</FieldLabel>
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
                Responsive Visibility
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
                      {bp}: {isHidden ? "Off" : "On"}
                    </button>
                  );
                })}
              </div>
            </div>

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
          </div>
        )}
      </div>
    </div>
  );
};
