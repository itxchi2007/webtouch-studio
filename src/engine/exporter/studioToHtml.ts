import type { StudioNode, StudioPage, StudioProject } from "../types";

const VOID_TAGS = new Set(["img", "hr", "br", "input", "meta", "link", "source"]);

function escapeAttr(val: string): string {
  return val
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeText(val: string): string {
  return val
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\r?\n/g, "<br />\n");
}

function renderNodeHtml(node: StudioNode, indent = "  "): string {
  const tag = node.tagName || "div";
  const classes = new Set<string>([`wt-node-${node.id}`]);
  for (const cls of node.sourceMeta?.preservedClasses ?? []) {
    if (!cls.startsWith("wt-node-")) classes.add(cls);
  }

  const attrs: string[] = [`class="${escapeAttr(Array.from(classes).join(" "))}"`];
  attrs.push(`data-wt-id="${escapeAttr(node.id)}"`);

  if (node.animations.some((a) => a.trigger === "scroll")) {
    attrs.push('data-wt-scroll="true"');
  }
  if (node.animations.some((a) => a.trigger === "tap")) {
    attrs.push('data-wt-tap="true"');
  }

  for (const [k, v] of Object.entries(node.attributes ?? {})) {
    if (k === "class" || k === "style" || k === "data-wt-id") continue;
    attrs.push(`${k}="${escapeAttr(v)}"`);
  }

  if (tag === "svg" && node.rawHtml !== undefined) {
    return `${indent}<svg ${attrs.join(" ")}>${node.rawHtml}</svg>`;
  }

  if (VOID_TAGS.has(tag)) {
    return `${indent}<${tag} ${attrs.join(" ")} />`;
  }

  if (node.children.length === 0) {
    const inner = node.rawHtml ?? (node.textContent ? escapeText(node.textContent) : "");
    return `${indent}<${tag} ${attrs.join(" ")}>${inner}</${tag}>`;
  }

  const childrenHtml = node.children
    .map((child) => renderNodeHtml(child, `${indent}  `))
    .join("\n");
  const textPart = node.textContent ? `\n${indent}  ${escapeText(node.textContent)}` : "";

  return `${indent}<${tag} ${attrs.join(" ")}>${textPart}\n${childrenHtml}\n${indent}</${tag}>`;
}

export function generatePageHtml(project: StudioProject, page: StudioPage): string {
  const headTags = (project.preservedHeadTags ?? []).join("\n    ");
  const bodyInner = renderNodeHtml(page.root, "    ");

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeText(project.name)} — ${escapeText(page.name)}</title>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Outfit:wght@500;600;700;800&display=swap" rel="stylesheet" />
    <link rel="stylesheet" href="./styles.css" />
    ${headTags}
  </head>
  <body>
${bodyInner}
    <script src="./script.js"></script>
  </body>
</html>
`;
}
