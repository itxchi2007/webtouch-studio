import { describe, expect, it } from "vitest";
import { exportStudioProject, importWebsiteFromFiles } from "../index";

describe("WebTouch HTML/CSS Importer & Exporter", () => {
  it("parses an existing HTML/CSS/Tailwind site into editable StudioNodes and exports cleanly", () => {
    const repoFiles: Record<string, string> = {
      "index.html": `<!doctype html>
<html>
  <head>
    <title>My Portfolio</title>
    <link rel="stylesheet" href="./styles.css" />
  </head>
  <body>
    <section class="hero p-8 flex flex-col gap-4">
      <h1 class="title">Hello World</h1>
      <button id="cta" class="btn">Explore</button>
    </section>
    <script>console.log("preserved");</script>
  </body>
</html>`,
      "styles.css": `
:root { --brand: #6366f1; }
.hero { background-color: #0f172a; }
.title { font-size: 42px; color: #ffffff; }
.btn { background: linear-gradient(135deg, #6366f1, #22d3ee); border-radius: 12px; padding: 12px 24px; }
.btn:hover { transform: scale(1.05); }
@media (max-width: 640px) {
  .title { font-size: 28px; }
}
`,
    };

    const project = importWebsiteFromFiles(repoFiles);
    expect(project.name).toBe("My Portfolio");
    expect(project.tokens["--brand"]).toBe("#6366f1");
    expect(project.preservedScripts?.some((s) => s.includes("preserved"))).toBe(true);

    const hero = project.pages[0].root.children[0];
    expect(hero.type).toBe("section");
    expect(hero.styles.desktop.default?.backgroundColor).toBe("#0f172a");
    expect(hero.styles.desktop.default?.paddingTop).toBe("32px");

    const title = hero.children[0];
    expect(title.type).toBe("heading");
    expect(title.styles.desktop.default?.fontSize).toBe("42px");
    expect(title.styles.mobile.default?.fontSize).toBe("28px");

    const btn = hero.children[1];
    expect(btn.type).toBe("button");
    expect(btn.styles.desktop.hover?.transform).toBe("scale(1.05)");

    const exported = exportStudioProject(project);
    expect(exported["index.html"]).toContain("Explore");
    expect(exported["styles.css"]).toContain("@media (max-width: 640px)");
    expect(exported["script.js"]).toContain("preserved");
    expect(exported["studio.json"]).toBeTruthy();

    // Lossless round-trip via studio.json
    const reimported = importWebsiteFromFiles(exported);
    expect(reimported.id).toBe(project.id);
    expect(reimported.pages[0].root.children[0].children[1].textContent).toBe("Explore");
  });

  it("preserves explicit newlines as <br /> on HTML export and restores them on import", () => {
    const project = importWebsiteFromFiles({
      "index.html": `<html><body><h1>Line One<br />Line Two</h1></body></html>`,
    });
    const heading = project.pages[0].root.children[0];
    expect(heading.textContent).toBe("Line One\nLine Two");

    const exported = exportStudioProject(project, { includeStudioJson: false });
    expect(exported["index.html"]).toContain("Line One<br />\nLine Two");
  });
});
