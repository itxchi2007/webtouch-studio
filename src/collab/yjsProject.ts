import * as Y from "yjs";
import type {
  Breakpoint,
  ElementState,
  ResponsiveStateStyles,
  StudioNode,
  StudioPage,
  StudioProject,
  StyleProps,
} from "../engine";

const BREAKPOINTS: Breakpoint[] = ["desktop", "tablet", "mobile"];
const STATES: ElementState[] = ["default", "hover", "active", "focus"];

function setIfChanged(ymap: Y.Map<unknown>, key: string, value: unknown): void {
  const prev = ymap.get(key);
  if (prev !== value) {
    if (value === undefined) {
      if (ymap.has(key)) ymap.delete(key);
    } else {
      ymap.set(key, value);
    }
  }
}

function flattenNodes(node: StudioNode, out: Map<string, StudioNode>): void {
  out.set(node.id, node);
  for (const ch of node.children) {
    flattenNodes(ch, out);
  }
}

/**
 * Syncs a StudioProject into a Y.Doc with node-level & breakpoint-state-level granularity
 * so concurrent edits across different elements or Desktop vs Mobile merge without conflict.
 */
export function syncProjectToYDoc(
  ydoc: Y.Doc,
  project: StudioProject,
  origin: string = "local"
): void {
  ydoc.transact(() => {
    const meta = ydoc.getMap<unknown>("meta");
    setIfChanged(meta, "version", project.version);
    setIfChanged(meta, "id", project.id);
    setIfChanged(meta, "name", project.name);
    setIfChanged(meta, "sourceKind", project.sourceKind);
    setIfChanged(meta, "tokensJson", JSON.stringify(project.tokens ?? {}));
    setIfChanged(meta, "customCss", project.customCss);
    setIfChanged(
      meta,
      "preservedScriptsJson",
      project.preservedScripts ? JSON.stringify(project.preservedScripts) : undefined
    );
    setIfChanged(
      meta,
      "preservedHeadTagsJson",
      project.preservedHeadTags ? JSON.stringify(project.preservedHeadTags) : undefined
    );
    if (project.linkedGithub) {
      const safeLinked = {
        owner: project.linkedGithub.owner,
        repo: project.linkedGithub.repo,
        branch: project.linkedGithub.branch,
        detectedStack: project.linkedGithub.detectedStack,
      };
      setIfChanged(meta, "linkedGithubJson", JSON.stringify(safeLinked));
    } else {
      setIfChanged(meta, "linkedGithubJson", undefined);
    }

    const pageOrder = ydoc.getArray<string>("pageOrder");
    const desiredPageIds = project.pages.map((p) => p.id);
    const currentPageIds = pageOrder.toArray();
    if (
      currentPageIds.length !== desiredPageIds.length ||
      currentPageIds.some((id, idx) => id !== desiredPageIds[idx])
    ) {
      pageOrder.delete(0, pageOrder.length);
      pageOrder.insert(0, desiredPageIds);
    }

    const pagesMap = ydoc.getMap<Y.Map<unknown>>("pagesMap");
    const validPageSet = new Set(desiredPageIds);
    for (const key of Array.from(pagesMap.keys())) {
      if (!validPageSet.has(key)) pagesMap.delete(key);
    }

    const allNodes = new Map<string, StudioNode>();
    for (const page of project.pages) {
      let pMap = pagesMap.get(page.id);
      if (!pMap) {
        pMap = new Y.Map<unknown>();
        pagesMap.set(page.id, pMap);
      }
      setIfChanged(pMap, "id", page.id);
      setIfChanged(pMap, "name", page.name);
      setIfChanged(pMap, "route", page.route);
      setIfChanged(pMap, "rootId", page.root.id);
      flattenNodes(page.root, allNodes);
    }

    const nodesMap = ydoc.getMap<Y.Map<unknown>>("nodesMap");
    for (const existingId of Array.from(nodesMap.keys())) {
      if (!allNodes.has(existingId)) nodesMap.delete(existingId);
    }

    for (const [nodeId, node] of allNodes.entries()) {
      let nMap = nodesMap.get(nodeId);
      if (!nMap) {
        nMap = new Y.Map<unknown>();
        nodesMap.set(nodeId, nMap);
      }
      setIfChanged(nMap, "id", node.id);
      setIfChanged(nMap, "name", node.name);
      setIfChanged(nMap, "type", node.type);
      setIfChanged(nMap, "tagName", node.tagName);
      setIfChanged(nMap, "textContent", node.textContent);
      setIfChanged(nMap, "locked", node.locked);
      setIfChanged(nMap, "rawHtml", node.rawHtml);
      setIfChanged(
        nMap,
        "attributesJson",
        node.attributes ? JSON.stringify(node.attributes) : undefined
      );
      setIfChanged(
        nMap,
        "hiddenOnJson",
        node.hiddenOn ? JSON.stringify(node.hiddenOn) : undefined
      );
      setIfChanged(nMap, "animationsJson", JSON.stringify(node.animations ?? []));
      setIfChanged(
        nMap,
        "sourceMetaJson",
        node.sourceMeta ? JSON.stringify(node.sourceMeta) : undefined
      );
      setIfChanged(
        nMap,
        "childIdsJson",
        JSON.stringify(node.children.map((c) => c.id))
      );

      for (const bp of BREAKPOINTS) {
        for (const st of STATES) {
          const stObj = node.styles[bp]?.[st];
          const key = `style_${bp}_${st}`;
          if (stObj && Object.keys(stObj).length > 0) {
            setIfChanged(nMap, key, JSON.stringify(stObj));
          } else {
            setIfChanged(nMap, key, undefined);
          }
        }
      }
    }
  }, origin);
}

function parseJsonSafe<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== "string" || !raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function yDocToProject(ydoc: Y.Doc): StudioProject | null {
  const meta = ydoc.getMap<unknown>("meta");
  const id = meta.get("id");
  if (typeof id !== "string" || !id) return null;

  const pageOrder = ydoc.getArray<string>("pageOrder").toArray();
  const pagesMap = ydoc.getMap<Y.Map<unknown>>("pagesMap");
  const nodesMap = ydoc.getMap<Y.Map<unknown>>("nodesMap");

  const rebuildNode = (nodeId: string, visited = new Set<string>()): StudioNode | null => {
    if (visited.has(nodeId)) return null;
    const nMap = nodesMap.get(nodeId);
    if (!nMap) return null;
    visited.add(nodeId);

    const styles: ResponsiveStateStyles = {
      desktop: {},
      tablet: {},
      mobile: {},
    };
    for (const bp of BREAKPOINTS) {
      for (const st of STATES) {
        const raw = nMap.get(`style_${bp}_${st}`);
        if (typeof raw === "string" && raw) {
          styles[bp][st] = parseJsonSafe<Partial<StyleProps>>(raw, {});
        }
      }
    }

    const childIds = parseJsonSafe<string[]>(nMap.get("childIdsJson"), []);
    const children: StudioNode[] = [];
    for (const cid of childIds) {
      const child = rebuildNode(cid, visited);
      if (child) children.push(child);
    }

    const node: StudioNode = {
      id: String(nMap.get("id") ?? nodeId),
      name: String(nMap.get("name") ?? "Element"),
      type: String(nMap.get("type") ?? "container") as StudioNode["type"],
      tagName: String(nMap.get("tagName") ?? "div"),
      children,
      styles,
      animations: parseJsonSafe(nMap.get("animationsJson"), []),
    };

    const textContent = nMap.get("textContent");
    if (typeof textContent === "string") node.textContent = textContent;
    const locked = nMap.get("locked");
    if (typeof locked === "boolean") node.locked = locked;
    const rawHtml = nMap.get("rawHtml");
    if (typeof rawHtml === "string") node.rawHtml = rawHtml;
    const attrs = parseJsonSafe<Record<string, string> | undefined>(
      nMap.get("attributesJson"),
      undefined
    );
    if (attrs) node.attributes = attrs;
    const hiddenOn = parseJsonSafe<Breakpoint[] | undefined>(
      nMap.get("hiddenOnJson"),
      undefined
    );
    if (hiddenOn) node.hiddenOn = hiddenOn;
    const sourceMeta = parseJsonSafe<StudioNode["sourceMeta"]>(
      nMap.get("sourceMetaJson"),
      undefined
    );
    if (sourceMeta) node.sourceMeta = sourceMeta;

    return node;
  };

  const pages: StudioPage[] = [];
  for (const pageId of pageOrder) {
    const pMap = pagesMap.get(pageId);
    if (!pMap) continue;
    const rootId = pMap.get("rootId");
    if (typeof rootId !== "string") continue;
    const root = rebuildNode(rootId);
    if (!root) continue;
    pages.push({
      id: String(pMap.get("id") ?? pageId),
      name: String(pMap.get("name") ?? "Page"),
      route: String(pMap.get("route") ?? "/"),
      root,
    });
  }

  if (pages.length === 0) return null;

  const project: StudioProject = {
    version: "1.0",
    id,
    name: String(meta.get("name") ?? "Shared Workspace"),
    pages,
    tokens: parseJsonSafe<Record<string, string>>(meta.get("tokensJson"), {}),
  };

  const sourceKind = meta.get("sourceKind");
  if (typeof sourceKind === "string") {
    project.sourceKind = sourceKind as StudioProject["sourceKind"];
  }
  const customCss = meta.get("customCss");
  if (typeof customCss === "string") project.customCss = customCss;
  const scripts = parseJsonSafe<string[] | undefined>(meta.get("preservedScriptsJson"), undefined);
  if (scripts) project.preservedScripts = scripts;
  const headTags = parseJsonSafe<string[] | undefined>(meta.get("preservedHeadTagsJson"), undefined);
  if (headTags) project.preservedHeadTags = headTags;
  const linked = parseJsonSafe<StudioProject["linkedGithub"]>(meta.get("linkedGithubJson"), undefined);
  if (linked) project.linkedGithub = linked;

  return project;
}
