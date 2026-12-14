import {
  createEmptyResponsiveStyles,
  type NodeType,
  type StudioNode,
  type StudioProject,
} from "./types";

let counter = 1;
export function createNodeId(prefix = "el"): string {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter.toString(36)}`;
}

export interface ElementTemplate {
  id: string;
  label: string;
  category: "layout" | "basic" | "widget";
  description: string;
  create: () => StudioNode;
}

export const ELEMENT_TEMPLATES: ElementTemplate[] = [
  {
    id: "section",
    label: "Section",
    category: "layout",
    description: "Full-width responsive container section",
    create: () => ({
      id: createNodeId("sec"),
      name: "Section",
      type: "section",
      tagName: "section",
      children: [],
      animations: [],
      styles: {
        desktop: {
          default: {
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "20px",
            width: "100%",
            paddingTop: "48px",
            paddingBottom: "48px",
            paddingLeft: "32px",
            paddingRight: "32px",
          },
        },
        tablet: {},
        mobile: {
          default: {
            paddingTop: "32px",
            paddingBottom: "32px",
            paddingLeft: "16px",
            paddingRight: "16px",
          },
        },
      },
    }),
  },
  {
    id: "grid",
    label: "Responsive Grid",
    category: "layout",
    description: "3-col PC -> 2-col Tablet -> 1-col Mobile",
    create: () => ({
      id: createNodeId("grid"),
      name: "Bento Grid",
      type: "grid",
      tagName: "div",
      children: [],
      animations: [],
      styles: {
        desktop: {
          default: {
            display: "grid",
            gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
            gap: "16px",
            width: "100%",
            maxWidth: "1100px",
          },
        },
        tablet: {
          default: {
            gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
          },
        },
        mobile: {
          default: {
            gridTemplateColumns: "repeat(1, minmax(0, 1fr))",
          },
        },
      },
    }),
  },
  {
    id: "tile",
    label: "Glass Tile",
    category: "widget",
    description: "KWGT-style customizable frosted glass tile",
    create: () => ({
      id: createNodeId("tile"),
      name: "Glass Tile",
      type: "tile",
      tagName: "div",
      animations: [
        {
          id: createNodeId("anim"),
          presetId: "lift-glow",
          trigger: "hover",
          durationMs: 260,
          delayMs: 0,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          iterationCount: 1,
        },
      ],
      styles: {
        desktop: {
          default: {
            display: "flex",
            flexDirection: "column",
            gap: "10px",
            paddingTop: "24px",
            paddingBottom: "24px",
            paddingLeft: "24px",
            paddingRight: "24px",
            backgroundColor: "rgba(30, 41, 59, 0.55)",
            backdropFilter: "blur(16px)",
            borderTopWidth: "1px",
            borderRightWidth: "1px",
            borderBottomWidth: "1px",
            borderLeftWidth: "1px",
            borderStyle: "solid",
            borderColor: "rgba(148, 163, 184, 0.2)",
            borderTopLeftRadius: "20px",
            borderTopRightRadius: "20px",
            borderBottomRightRadius: "20px",
            borderBottomLeftRadius: "20px",
            boxShadow: "0 16px 40px rgba(0, 0, 0, 0.35)",
          },
          hover: {
            borderColor: "rgba(99, 102, 241, 0.55)",
          },
        },
        tablet: {},
        mobile: {},
      },
      children: [
        {
          id: createNodeId("h"),
          name: "Tile Title",
          type: "heading",
          tagName: "h3",
          textContent: "Custom Widget Tile",
          children: [],
          animations: [],
          styles: createEmptyResponsiveStyles({
            fontSize: "20px",
            fontWeight: "700",
            color: "#f8fafc",
            marginTop: "0px",
            marginBottom: "0px",
          }),
        },
        {
          id: createNodeId("p"),
          name: "Tile Subtitle",
          type: "text",
          tagName: "p",
          textContent: "Tap or hover to customize every border, blur, shadow, and animation.",
          children: [],
          animations: [],
          styles: createEmptyResponsiveStyles({
            fontSize: "14px",
            lineHeight: "1.6",
            color: "#94a3b8",
            marginTop: "0px",
            marginBottom: "0px",
          }),
        },
      ],
    }),
  },
  {
    id: "button",
    label: "Action Button",
    category: "basic",
    description: "Interactive gradient CTA button",
    create: () => ({
      id: createNodeId("btn"),
      name: "Action Button",
      type: "button",
      tagName: "button",
      textContent: "Get Started",
      children: [],
      animations: [
        {
          id: createNodeId("anim"),
          presetId: "press-squish",
          trigger: "tap",
          durationMs: 180,
          delayMs: 0,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          iterationCount: 1,
        },
      ],
      styles: {
        desktop: {
          default: {
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            paddingTop: "12px",
            paddingBottom: "12px",
            paddingLeft: "24px",
            paddingRight: "24px",
            backgroundImage: "linear-gradient(135deg, #6366f1 0%, #8b5cf6 50%, #06b6d4 100%)",
            color: "#ffffff",
            fontSize: "15px",
            fontWeight: "600",
            borderTopWidth: "0px",
            borderRightWidth: "0px",
            borderBottomWidth: "0px",
            borderLeftWidth: "0px",
            borderTopLeftRadius: "14px",
            borderTopRightRadius: "14px",
            borderBottomRightRadius: "14px",
            borderBottomLeftRadius: "14px",
            boxShadow: "0 10px 28px rgba(99, 102, 241, 0.35)",
            cursor: "pointer",
            transitionDuration: "200ms",
          },
          hover: {
            transform: "translateY(-2px) scale(1.02)",
            boxShadow: "0 14px 34px rgba(99, 102, 241, 0.5)",
          },
        },
        tablet: {},
        mobile: {},
      },
    }),
  },
  {
    id: "heading",
    label: "Heading",
    category: "basic",
    description: "Display headline with responsive sizing",
    create: () => ({
      id: createNodeId("h2"),
      name: "Heading",
      type: "heading",
      tagName: "h2",
      textContent: "Crafted Like KWGT, Built for the Web",
      children: [],
      animations: [],
      styles: {
        desktop: {
          default: {
            fontFamily: "'Outfit', sans-serif",
            fontSize: "44px",
            fontWeight: "800",
            lineHeight: "1.15",
            letterSpacing: "-0.02em",
            color: "#f8fafc",
            textAlign: "center",
            marginTop: "0px",
            marginBottom: "0px",
          },
        },
        tablet: {
          default: { fontSize: "36px" },
        },
        mobile: {
          default: { fontSize: "28px" },
        },
      },
    }),
  },
  {
    id: "text",
    label: "Text Block",
    category: "basic",
    description: "Paragraph or label element",
    create: () => ({
      id: createNodeId("txt"),
      name: "Text",
      type: "text",
      tagName: "p",
      textContent: "Customize spacing, gradients, animations, and mobile overrides per element.",
      children: [],
      animations: [],
      styles: createEmptyResponsiveStyles({
        fontSize: "16px",
        lineHeight: "1.6",
        color: "#cbd5e1",
        marginTop: "0px",
        marginBottom: "0px",
      }),
    }),
  },
  {
    id: "image",
    label: "Image",
    category: "basic",
    description: "Responsive rounded image frame",
    create: () => ({
      id: createNodeId("img"),
      name: "Image",
      type: "image",
      tagName: "img",
      attributes: {
        src: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=900&q=80",
        alt: "Abstract gradient artwork",
      },
      children: [],
      animations: [],
      styles: createEmptyResponsiveStyles({
        width: "100%",
        maxWidth: "480px",
        height: "240px",
        borderTopLeftRadius: "18px",
        borderTopRightRadius: "18px",
        borderBottomRightRadius: "18px",
        borderBottomLeftRadius: "18px",
        boxShadow: "0 16px 36px rgba(0, 0, 0, 0.4)",
      }),
    }),
  },
  {
    id: "divider",
    label: "Divider",
    category: "basic",
    description: "Subtle horizontal separator",
    create: () => ({
      id: createNodeId("div"),
      name: "Divider",
      type: "divider",
      tagName: "hr",
      children: [],
      animations: [],
      styles: createEmptyResponsiveStyles({
        width: "100%",
        height: "1px",
        backgroundColor: "rgba(148, 163, 184, 0.2)",
        borderTopWidth: "0px",
        borderRightWidth: "0px",
        borderBottomWidth: "0px",
        borderLeftWidth: "0px",
        marginTop: "12px",
        marginBottom: "12px",
      }),
    }),
  },
];

export function createStarterProject(): StudioProject {
  const heroSection = ELEMENT_TEMPLATES.find((t) => t.id === "section")!.create();
  heroSection.name = "Hero Section";
  heroSection.styles.desktop.default = {
    ...heroSection.styles.desktop.default,
    paddingTop: "72px",
    paddingBottom: "56px",
    gap: "20px",
  };

  const badge: StudioNode = {
    id: createNodeId("badge"),
    name: "Status Pill",
    type: "button",
    tagName: "span",
    textContent: "WEBTOUCH STUDIO v1.0",
    children: [],
    animations: [
      {
        id: createNodeId("anim"),
        presetId: "pulse-soft",
        trigger: "loop",
        durationMs: 2600,
        delayMs: 0,
        easing: "ease-in-out",
        iterationCount: "infinite",
      },
    ],
    styles: createEmptyResponsiveStyles({
      display: "inline-flex",
      alignItems: "center",
      paddingTop: "6px",
      paddingBottom: "6px",
      paddingLeft: "14px",
      paddingRight: "14px",
      backgroundColor: "rgba(99, 102, 241, 0.16)",
      borderTopWidth: "1px",
      borderRightWidth: "1px",
      borderBottomWidth: "1px",
      borderLeftWidth: "1px",
      borderStyle: "solid",
      borderColor: "rgba(129, 140, 248, 0.35)",
      borderTopLeftRadius: "9999px",
      borderTopRightRadius: "9999px",
      borderBottomRightRadius: "9999px",
      borderBottomLeftRadius: "9999px",
      color: "#a5b4fc",
      fontSize: "12px",
      fontWeight: "700",
      letterSpacing: "0.08em",
    }),
  };

  const headline = ELEMENT_TEMPLATES.find((t) => t.id === "heading")!.create();
  headline.name = "Hero Headline";
  headline.animations = [
    {
      id: createNodeId("anim"),
      presetId: "slide-up",
      trigger: "mount",
      durationMs: 550,
      delayMs: 60,
      easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      iterationCount: 1,
    },
  ];

  const subtitle = ELEMENT_TEMPLATES.find((t) => t.id === "text")!.create();
  subtitle.name = "Hero Description";
  subtitle.textContent =
    "Pull your existing GitHub websites, customize every button, tile, glass effect, and animation, optimize for PC & Mobile, and push back in one click.";
  subtitle.styles.desktop.default = {
    ...subtitle.styles.desktop.default,
    maxWidth: "620px",
    textAlign: "center",
    fontSize: "17px",
    color: "#94a3b8",
  };

  const ctaBtn = ELEMENT_TEMPLATES.find((t) => t.id === "button")!.create();
  ctaBtn.name = "Primary CTA";
  ctaBtn.textContent = "Pull from GitHub or Edit Me";

  const bentoGrid = ELEMENT_TEMPLATES.find((t) => t.id === "grid")!.create();
  const tile1 = ELEMENT_TEMPLATES.find((t) => t.id === "tile")!.create();
  tile1.name = "Granular Inspector Tile";
  tile1.children[0].textContent = "KWGT-Level Control";
  tile1.children[1].textContent = "Tune padding, gradients, frosted blur, corners, borders, and hover states per element.";

  const tile2 = ELEMENT_TEMPLATES.find((t) => t.id === "tile")!.create();
  tile2.name = "Animations Tile";
  tile2.children[0].textContent = "Motion & Micro-Interactions";
  tile2.children[1].textContent = "Attach entrance, loop, hover, tap, and scroll-reveal animations with custom timing.";

  const tile3 = ELEMENT_TEMPLATES.find((t) => t.id === "tile")!.create();
  tile3.name = "GitHub Sync Tile";
  tile3.children[0].textContent = "GitHub Pull & Push";
  tile3.children[1].textContent = "Clone existing repos into editable tiles and push clean commits right back to GitHub.";

  bentoGrid.children = [tile1, tile2, tile3];
  heroSection.children = [badge, headline, subtitle, ctaBtn, bentoGrid];

  return {
    version: "1.0",
    id: createNodeId("proj"),
    name: "WebTouch Starter",
    tokens: {
      "--wt-accent": "#6366f1",
      "--wt-surface": "rgba(30, 41, 59, 0.55)",
    },
    pages: [
      {
        id: createNodeId("page"),
        name: "Home",
        route: "/",
        root: {
          id: createNodeId("body"),
          name: "Page Body",
          type: "page" as NodeType,
          tagName: "div",
          children: [heroSection],
          animations: [],
          styles: {
            desktop: {
              default: {
                display: "flex",
                flexDirection: "column",
                minHeight: "100vh",
                backgroundColor: "#090b10",
                backgroundImage:
                  "radial-gradient(circle at 20% 10%, rgba(99, 102, 241, 0.22), transparent 42%), radial-gradient(circle at 80% 30%, rgba(6, 182, 212, 0.16), transparent 45%)",
                color: "#f8fafc",
              },
            },
            tablet: {},
            mobile: {},
          },
        },
      },
    ],
  };
}
