export type Breakpoint = "desktop" | "tablet" | "mobile";

export type ElementState = "default" | "hover" | "active" | "focus";

export type NodeType =
  | "page"
  | "section"
  | "container"
  | "grid"
  | "text"
  | "heading"
  | "button"
  | "tile"
  | "card"
  | "image"
  | "svg"
  | "divider"
  | "raw-html";

export interface StyleProps {
  // Layout
  display?: string;
  flexDirection?: string;
  flexWrap?: string;
  justifyContent?: string;
  alignItems?: string;
  alignSelf?: string;
  flexGrow?: string;
  gap?: string;
  rowGap?: string;
  columnGap?: string;
  gridTemplateColumns?: string;
  gridTemplateRows?: string;
  position?: string;
  top?: string;
  right?: string;
  bottom?: string;
  left?: string;
  zIndex?: string;
  overflow?: string;

  // Sizing
  width?: string;
  height?: string;
  minWidth?: string;
  maxWidth?: string;
  minHeight?: string;
  maxHeight?: string;
  aspectRatio?: string;

  // Spacing
  marginTop?: string;
  marginRight?: string;
  marginBottom?: string;
  marginLeft?: string;
  paddingTop?: string;
  paddingRight?: string;
  paddingBottom?: string;
  paddingLeft?: string;

  // Paint & Surface
  backgroundColor?: string;
  backgroundImage?: string;
  backgroundSize?: string;
  backgroundPosition?: string;
  backdropFilter?: string;
  opacity?: string;
  mixBlendMode?: string;
  filter?: string;
  cursor?: string;

  // Border & Radius & Elevation
  borderTopWidth?: string;
  borderRightWidth?: string;
  borderBottomWidth?: string;
  borderLeftWidth?: string;
  borderStyle?: string;
  borderColor?: string;
  borderTopLeftRadius?: string;
  borderTopRightRadius?: string;
  borderBottomRightRadius?: string;
  borderBottomLeftRadius?: string;
  boxShadow?: string;

  // Typography
  color?: string;
  fontFamily?: string;
  fontSize?: string;
  fontWeight?: string;
  lineHeight?: string;
  letterSpacing?: string;
  textAlign?: string;
  textDecoration?: string;
  textTransform?: string;
  textShadow?: string;
  whiteSpace?: string;

  // Transform & Transitions
  transform?: string;
  transformOrigin?: string;
  transitionProperty?: string;
  transitionDuration?: string;
  transitionTimingFunction?: string;
}

export type ResponsiveStateStyles = Record<
  Breakpoint,
  Partial<Record<ElementState, Partial<StyleProps>>>
>;

export type AnimationTrigger = "mount" | "hover" | "tap" | "scroll" | "loop";

export interface AnimationBinding {
  id: string;
  presetId: string;
  trigger: AnimationTrigger;
  durationMs: number;
  delayMs: number;
  easing: string;
  iterationCount: number | "infinite";
  customProps?: Record<string, string | number>;
}

export interface TsxSourceMeta {
  filePath: string;
  jsxTagName: string;
  openingTagInsertPos: number;
  classAttrStart?: number;
  classAttrEnd?: number;
  classAttrKind?: "string" | "expr";
  originalClassAttrRaw?: string;
  textStart?: number;
  textEnd?: number;
  originalText?: string;
  isDynamicText?: boolean;
}

export interface NodeSourceMeta {
  originalSelector?: string;
  preservedClasses?: string[];
  originalFile?: string;
  tsxMeta?: TsxSourceMeta;
}

export interface StudioNode {
  id: string;
  name: string;
  type: NodeType;
  tagName: string;
  textContent?: string;
  attributes?: Record<string, string>;
  children: StudioNode[];
  styles: ResponsiveStateStyles;
  hiddenOn?: Breakpoint[];
  animations: AnimationBinding[];
  locked?: boolean;
  rawHtml?: string;
  sourceMeta?: NodeSourceMeta;
}

export interface StudioPage {
  id: string;
  name: string;
  route: string;
  root: StudioNode;
}

export interface LinkedGitHubRepo {
  owner: string;
  repo: string;
  branch: string;
  lastCommitSha?: string;
  detectedStack?: string;
  originalFiles?: Record<string, string>;
}

export interface StudioProject {
  version: "1.0";
  id: string;
  name: string;
  sourceKind?: "static" | "react-vite" | "nextjs";
  assets?: Record<string, string>;
  pages: StudioPage[];
  tokens: Record<string, string>;
  customCss?: string;
  preservedScripts?: string[];
  preservedHeadTags?: string[];
  linkedGithub?: LinkedGitHubRepo;
}

export function createEmptyResponsiveStyles(
  desktopDefault: Partial<StyleProps> = {}
): ResponsiveStateStyles {
  return {
    desktop: { default: { ...desktopDefault } },
    tablet: {},
    mobile: {},
  };
}
