import type { StudioProject } from "../types";
import { generateProjectCss, type AnimationBindingCssHook } from "./studioToCss";
import { generatePageHtml } from "./studioToHtml";
import { generateProjectJs } from "./studioToJs";
import { exportPatchedReactRepo } from "./tsxPatcher";

export interface ExportOptions {
  animationKeyframesCss?: string;
  animationBindingCss?: AnimationBindingCssHook;
  includeStudioJson?: boolean;
}

export function exportStudioProject(
  project: StudioProject,
  options: ExportOptions = {}
): Record<string, string> {
  if (
    (project.sourceKind === "react-vite" || project.sourceKind === "nextjs") &&
    project.linkedGithub?.originalFiles
  ) {
    return exportPatchedReactRepo(project, project.linkedGithub.originalFiles, {
      animationKeyframesCss: options.animationKeyframesCss,
      animationBindingCss: options.animationBindingCss,
    });
  }

  const files: Record<string, string> = {};

  for (let i = 0; i < project.pages.length; i++) {
    const page = project.pages[i];
    const cleanRoute = page.route.replace(/^\//, "");
    const fileName =
      i === 0 || cleanRoute === ""
        ? "index.html"
        : cleanRoute.endsWith(".html")
          ? cleanRoute
          : `${cleanRoute}.html`;
    files[fileName] = generatePageHtml(project, page);
  }

  files["styles.css"] = generateProjectCss(project, {
    animationKeyframesCss: options.animationKeyframesCss,
    animationBindingCss: options.animationBindingCss,
  });
  files["script.js"] = generateProjectJs(project);

  if (options.includeStudioJson !== false) {
    // Strip linkedGithub.originalFiles snapshot inside studio.json to avoid recursive bloat
    const cleanProject: StudioProject = {
      ...project,
      assets: undefined,
      linkedGithub: project.linkedGithub
        ? { ...project.linkedGithub, originalFiles: undefined }
        : undefined,
    };
    files["studio.json"] = JSON.stringify(cleanProject, null, 2);
  }

  return files;
}

export { generateProjectCss, generatePageHtml, generateProjectJs, exportPatchedReactRepo };
