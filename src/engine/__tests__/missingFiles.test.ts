import { describe, expect, it } from "vitest";
import { detectMissingReferencedFiles } from "../importer/missingFiles";
import { parseGitHubRepoUrl } from "../../github/publicPull";

describe("Missing Referenced File Detector & GitHub URL Parser", () => {
  it("detects missing CSS, JS, images, and TSX component imports from partial dropped files", () => {
    const partialHtml = {
      "index.html": `<!doctype html><html><head>
        <link rel="stylesheet" href="./styles/main.css" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter" />
      </head><body>
        <img src="./assets/hero.png" />
        <script src="./app.js"></script>
      </body></html>`,
    };
    const missingHtml = detectMissingReferencedFiles(partialHtml);
    expect(missingHtml).toContain("styles/main.css");
    expect(missingHtml).toContain("assets/hero.png");
    expect(missingHtml).toContain("app.js");
    expect(missingHtml.some((m) => m.includes("fonts.googleapis"))).toBe(false);

    const partialTsx = {
      "src/App.tsx": `import Hero from "./components/Hero";
import "./index.css";
export default function App() { return <Hero />; }`,
    };
    const missingTsx = detectMissingReferencedFiles(partialTsx);
    expect(missingTsx).toContain("src/components/Hero");
    expect(missingTsx).toContain("src/index.css");
  });

  it("parses full GitHub URLs, branch subpaths, and owner/repo slugs", () => {
    expect(parseGitHubRepoUrl("https://github.com/vercel/next.js")).toEqual({
      owner: "vercel",
      repo: "next.js",
    });
    expect(parseGitHubRepoUrl("https://github.com/octocat/hello-world/tree/dev/examples/web")).toEqual({
      owner: "octocat",
      repo: "hello-world",
      branch: "dev",
      subPath: "examples/web",
    });
    expect(parseGitHubRepoUrl("ram/webtouch-studio")).toEqual({
      owner: "ram",
      repo: "webtouch-studio",
    });
  });
});
