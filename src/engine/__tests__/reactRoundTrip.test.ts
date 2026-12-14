import { describe, expect, it } from "vitest";
import { exportStudioProject, importWebsiteFromFiles, type StudioNode } from "../index";

function findNodeByText(root: StudioNode, text: string): StudioNode | null {
  if (root.textContent?.includes(text)) return root;
  for (const ch of root.children) {
    const found = findNodeByText(ch, text);
    if (found) return found;
  }
  return null;
}

describe("React / Vite / Next.js TSX AST Importer & Surgical Patcher", () => {
  it("imports TSX components with Tailwind, dynamic expressions, and patches back cleanly without breaking hooks", () => {
    const repoFiles: Record<string, string> = {
      "package.json": JSON.stringify({
        name: "my-next-site",
        dependencies: { next: "15.0.0", react: "19.0.0" },
      }),
      "app/layout.tsx": `export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html><body>{children}</body></html>;
}`,
      "app/page.tsx": `'use client';
import { useState } from "react";

export default function HomePage() {
  const [count, setCount] = useState(0);
  return (
    <section className="p-8 flex flex-col gap-4">
      <h1 className="text-4xl font-bold">Welcome Home</h1>
      <button onClick={() => setCount(c => c + 1)} className="px-6 py-3 rounded-xl bg-indigo-600">
        Launch App
      </button>
      <p>Clicks: {count}</p>
    </section>
  );
}`,
    };

    const project = importWebsiteFromFiles(repoFiles, "my-next-site");
    expect(project.sourceKind).toBe("nextjs");
    project.linkedGithub = {
      owner: "user",
      repo: "my-next-site",
      branch: "main",
      originalFiles: repoFiles,
    };

    const homePage = project.pages.find((p) => p.route.includes("app/page.tsx"))!;
    expect(homePage).toBeTruthy();

    const btn = findNodeByText(homePage.root, "Launch App")!;
    expect(btn).toBeTruthy();
    expect(btn.type).toBe("button");

    // Simulate editing button text, adding mobile radius override & glassmorphism
    btn.textContent = "Get Started Now";
    btn.styles.desktop.default = {
      ...btn.styles.desktop.default,
      backdropFilter: "blur(16px)",
    };
    btn.styles.mobile.default = {
      borderTopLeftRadius: "9999px",
    };

    const patched = exportStudioProject(project);
    expect(patched["app/page.tsx"]).toContain("useState(0)");
    expect(patched["app/page.tsx"]).toContain("onClick={() => setCount(c => c + 1)}");
    expect(patched["app/page.tsx"]).toContain("Get Started Now");
    expect(patched["app/page.tsx"]).toContain(`wt-node-${btn.id}`);
    expect(patched["app/webtouch-overrides.css"]).toContain("backdrop-filter: blur(16px)");
    expect(patched["app/webtouch-overrides.css"]).toContain("@media (max-width: 640px)");
    expect(patched["app/layout.tsx"]).toContain('import "./webtouch-overrides.css";');
    expect(patched["studio.json"]).toBeTruthy();
  });
});
