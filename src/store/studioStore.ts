import { create } from "zustand";
import {
  createStarterProject,
  createNodeId,
  ELEMENT_TEMPLATES,
  type AnimationBinding,
  type Breakpoint,
  type ElementState,
  type LinkedGitHubRepo,
  type StudioNode,
  type StudioPage,
  type StudioProject,
  type StyleProps,
} from "../engine";
import type { GitHubUser } from "../github";
import {
  generateRoomId,
  RealtimeRoomSession,
  type CollabPeer,
} from "../collab";

const STORAGE_PROJECT_KEY = "webtouch.activeProject.v1";
const STORAGE_GH_TOKEN_KEY = "webtouch.ghToken.v1";
const STORAGE_COLLAB_NAME_KEY = "webtouch.collabName.v1";

let activeRoomSession: RealtimeRoomSession | null = null;
let applyingRemoteUpdate = false;

function cloneProject(proj: StudioProject): StudioProject {
  return JSON.parse(JSON.stringify(proj)) as StudioProject;
}

export function findNodeById(node: StudioNode, id: string): StudioNode | null {
  if (node.id === id) return node;
  for (const child of node.children) {
    const found = findNodeById(child, id);
    if (found) return found;
  }
  return null;
}

function updateNodeTree(
  node: StudioNode,
  targetId: string,
  updater: (n: StudioNode) => StudioNode
): StudioNode {
  if (node.id === targetId) {
    return updater(node);
  }
  if (node.children.length === 0) return node;
  let changed = false;
  const nextChildren = node.children.map((child) => {
    const updated = updateNodeTree(child, targetId, updater);
    if (updated !== child) changed = true;
    return updated;
  });
  return changed ? { ...node, children: nextChildren } : node;
}

function removeNodeFromTree(node: StudioNode, targetId: string): StudioNode {
  const filtered = node.children.filter((c) => c.id !== targetId);
  if (filtered.length !== node.children.length) {
    return { ...node, children: filtered };
  }
  return {
    ...node,
    children: node.children.map((c) => removeNodeFromTree(c, targetId)),
  };
}

function duplicateNodeDeep(node: StudioNode): StudioNode {
  return {
    ...JSON.parse(JSON.stringify(node)),
    id: createNodeId(node.type),
    name: `${node.name} Copy`,
    children: node.children.map(duplicateNodeDeep),
  };
}

function moveNodeInTree(
  node: StudioNode,
  targetId: string,
  direction: "up" | "down"
): StudioNode {
  const idx = node.children.findIndex((c) => c.id === targetId);
  if (idx !== -1) {
    const nextIdx = direction === "up" ? idx - 1 : idx + 1;
    if (nextIdx < 0 || nextIdx >= node.children.length) return node;
    const copy = [...node.children];
    const [item] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, item);
    return { ...node, children: copy };
  }
  return {
    ...node,
    children: node.children.map((c) => moveNodeInTree(c, targetId, direction)),
  };
}

function loadInitialProject(): StudioProject {
  try {
    const raw = localStorage.getItem(STORAGE_PROJECT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StudioProject;
      if (parsed && Array.isArray(parsed.pages) && parsed.pages.length > 0) {
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }
  return createStarterProject();
}

function containsNodeId(root: StudioNode, targetId: string): boolean {
  if (root.id === targetId) return true;
  return root.children.some((c) => containsNodeId(c, targetId));
}

function reorderNodeInTree(
  root: StudioNode,
  draggedId: string,
  targetId: string,
  position: "before" | "after" | "inside"
): StudioNode {
  if (draggedId === targetId) return root;
  const dragged = findNodeById(root, draggedId);
  if (!dragged || containsNodeId(dragged, targetId)) return root;

  const withoutDragged = removeNodeFromTree(root, draggedId);

  if (position === "inside") {
    return updateNodeTree(withoutDragged, targetId, (target) => ({
      ...target,
      children: [...target.children, dragged],
    }));
  }

  const insertRelative = (node: StudioNode): StudioNode => {
    const idx = node.children.findIndex((c) => c.id === targetId);
    if (idx !== -1) {
      const copy = [...node.children];
      copy.splice(position === "before" ? idx : idx + 1, 0, dragged);
      return { ...node, children: copy };
    }
    return { ...node, children: node.children.map(insertRelative) };
  };

  return insertRelative(withoutDragged);
}

function persistProject(project: StudioProject): void {
  try {
    localStorage.setItem(STORAGE_PROJECT_KEY, JSON.stringify(project));
  } catch {
    try {
      // Fallback: strip heavy originalFiles/assets snapshot so project edits still save
      const slim: StudioProject = {
        ...project,
        assets: undefined,
        linkedGithub: project.linkedGithub
          ? { ...project.linkedGithub, originalFiles: undefined }
          : undefined,
      };
      localStorage.setItem(STORAGE_PROJECT_KEY, JSON.stringify(slim));
    } catch {
      // ignore quota errors
    }
  }
}

export type InspectorTab = "content" | "layout" | "paint" | "type" | "motion";
export type InspectorMode = "easy" | "pro";
export type MobileSheet = "none" | "layers" | "add" | "inspector" | "github";
export type ExpressiveTheme = "iris" | "cyan" | "rose" | "emerald" | "amber";

const STORAGE_THEME_KEY = "webtouch.theme.v1";

interface StudioState {
  project: StudioProject;
  activePageId: string;
  selectedNodeId: string | null;
  breakpoint: Breakpoint;
  elementState: ElementState;
  inspectorTab: InspectorTab;
  inspectorMode: InspectorMode;
  previewMode: boolean;
  zoom: number;
  mobileSheet: MobileSheet;
  expressiveTheme: ExpressiveTheme;
  canvasReplayTick: number;

  historyPast: StudioProject[];
  historyFuture: StudioProject[];

  githubToken: string;
  githubUser: GitHubUser | null;
  githubModalOpen: boolean;
  importModalOpen: boolean;
  exportModalOpen: boolean;
  stagedImportFiles: { files: Record<string, string>; assets: Record<string, string> } | null;

  collabModalOpen: boolean;
  collabRoomId: string | null;
  collabStatus: "idle" | "connecting" | "connected" | "error";
  collabError: string | null;
  collabDisplayName: string;
  collabPeers: CollabPeer[];
  collabSelfClientId: string | null;

  // Actions
  setProject: (project: StudioProject, recordHistory?: boolean) => void;
  resetToStarter: () => void;
  renameProject: (name: string) => void;
  selectPage: (pageId: string) => void;
  addPage: (name: string) => void;
  selectNode: (nodeId: string | null) => void;
  setBreakpoint: (bp: Breakpoint) => void;
  setElementState: (state: ElementState) => void;
  setInspectorTab: (tab: InspectorTab) => void;
  setInspectorMode: (mode: InspectorMode) => void;
  setPreviewMode: (preview: boolean) => void;
  setZoom: (zoom: number) => void;
  setMobileSheet: (sheet: MobileSheet) => void;
  setExpressiveTheme: (theme: ExpressiveTheme) => void;
  triggerCanvasReplay: () => void;
  setGitHubModalOpen: (open: boolean) => void;
  setImportModalOpen: (open: boolean) => void;
  setExportModalOpen: (open: boolean) => void;
  setStagedImportFiles: (
    staged: { files: Record<string, string>; assets: Record<string, string> } | null
  ) => void;

  updateNodeMeta: (
    nodeId: string,
    patch: Partial<Pick<StudioNode, "name" | "textContent" | "tagName" | "locked" | "hiddenOn" | "attributes">>
  ) => void;
  updateNodeStyle: (
    nodeId: string,
    patch: Partial<StyleProps>,
    bpOverride?: Breakpoint,
    stateOverride?: ElementState
  ) => void;
  clearNodeBreakpointState: (nodeId: string, bp: Breakpoint, state: ElementState) => void;

  addElementFromTemplate: (templateId: string, parentId?: string) => void;
  duplicateSelectedNode: (nodeId: string) => void;
  deleteNode: (nodeId: string) => void;
  moveNode: (nodeId: string, direction: "up" | "down") => void;
  reorderNode: (draggedId: string, targetId: string, position: "before" | "after" | "inside") => void;
  setDesignToken: (key: string, value: string) => void;
  deleteDesignToken: (key: string) => void;

  addAnimation: (nodeId: string, binding: Omit<AnimationBinding, "id">) => void;
  updateAnimation: (nodeId: string, animId: string, patch: Partial<AnimationBinding>) => void;
  removeAnimation: (nodeId: string, animId: string) => void;

  undo: () => void;
  redo: () => void;

  setGitHubSession: (token: string, user: GitHubUser | null) => void;
  logoutGitHub: () => void;
  setLinkedGithub: (linked: LinkedGitHubRepo | undefined) => void;

  setCollabModalOpen: (open: boolean) => void;
  setCollabDisplayName: (name: string) => void;
  startOrJoinRoom: (roomId?: string) => Promise<string | null>;
  leaveRoom: () => Promise<void>;
}

const initialProject = loadInitialProject();

export const useStudioStore = create<StudioState>((set, get) => {
  const commitProject = (next: StudioProject, pushHistory = true) => {
    const prev = get().project;
    persistProject(next);
    if (!applyingRemoteUpdate && activeRoomSession) {
      activeRoomSession.pushLocalProject(next);
    }
    if (!pushHistory) {
      set({ project: next });
      return;
    }
    const past = [...get().historyPast, cloneProject(prev)].slice(-40);
    set({ project: next, historyPast: past, historyFuture: [] });
  };

  const mutateActivePageRoot = (
    mutator: (root: StudioNode) => StudioNode,
    pushHistory = true
  ) => {
    const { project, activePageId } = get();
    const nextPages: StudioPage[] = project.pages.map((p) =>
      p.id === activePageId ? { ...p, root: mutator(p.root) } : p
    );
    commitProject({ ...project, pages: nextPages }, pushHistory);
  };

  return {
    project: initialProject,
    activePageId: initialProject.pages[0].id,
    selectedNodeId: initialProject.pages[0].root.children[0]?.id ?? initialProject.pages[0].root.id,
    breakpoint: "desktop",
    elementState: "default",
    inspectorTab: "paint",
    inspectorMode: "easy",
    previewMode: false,
    zoom: 1,
    mobileSheet: "none",
    expressiveTheme: (() => {
      try {
        return (localStorage.getItem(STORAGE_THEME_KEY) as ExpressiveTheme) || "iris";
      } catch {
        return "iris";
      }
    })(),
    canvasReplayTick: 0,

    historyPast: [],
    historyFuture: [],

    githubToken: (() => {
      try {
        return localStorage.getItem(STORAGE_GH_TOKEN_KEY) ?? "";
      } catch {
        return "";
      }
    })(),
    githubUser: null,
    githubModalOpen: false,
    importModalOpen: false,
    exportModalOpen: false,
    stagedImportFiles: null,

    collabModalOpen: false,
    collabRoomId: null,
    collabStatus: "idle",
    collabError: null,
    collabDisplayName: (() => {
      try {
        return localStorage.getItem(STORAGE_COLLAB_NAME_KEY) || "Creator";
      } catch {
        return "Creator";
      }
    })(),
    collabPeers: [],
    collabSelfClientId: null,

    setProject: (project, recordHistory = true) => {
      const firstPage = project.pages[0];
      commitProject(project, recordHistory);
      set({
        activePageId: firstPage.id,
        selectedNodeId: firstPage.root.children[0]?.id ?? firstPage.root.id,
      });
    },

    resetToStarter: () => {
      const starter = createStarterProject();
      commitProject(starter, true);
      set({
        activePageId: starter.pages[0].id,
        selectedNodeId: starter.pages[0].root.children[0]?.id ?? starter.pages[0].root.id,
      });
    },

    renameProject: (name) => {
      commitProject({ ...get().project, name }, true);
    },

    selectPage: (pageId) => {
      const page = get().project.pages.find((p) => p.id === pageId);
      if (!page) return;
      set({
        activePageId: pageId,
        selectedNodeId: page.root.children[0]?.id ?? page.root.id,
      });
    },

    addPage: (name) => {
      const cleanRoute = `/${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "page"}.html`;
      const starter = createStarterProject();
      const newPage: StudioPage = {
        ...starter.pages[0],
        id: createNodeId("page"),
        name,
        route: cleanRoute,
      };
      const proj = get().project;
      commitProject({ ...proj, pages: [...proj.pages, newPage] }, true);
      set({ activePageId: newPage.id, selectedNodeId: newPage.root.id });
    },

    selectNode: (nodeId) => {
      set({ selectedNodeId: nodeId });
      activeRoomSession?.updatePresence({ selectedNodeId: nodeId });
    },
    setBreakpoint: (breakpoint) => {
      set({ breakpoint });
      activeRoomSession?.updatePresence({ breakpoint });
    },
    setElementState: (elementState) => set({ elementState }),
    setInspectorTab: (inspectorTab) => set({ inspectorTab }),
    setInspectorMode: (inspectorMode) =>
      set((s) => ({
        inspectorMode,
        elementState:
          inspectorMode === "easy" && (s.elementState === "active" || s.elementState === "focus")
            ? "default"
            : s.elementState,
      })),
    setPreviewMode: (previewMode) => set({ previewMode }),
    setZoom: (zoom) => set({ zoom: Math.min(1.5, Math.max(0.4, zoom)) }),
    setMobileSheet: (mobileSheet) => set({ mobileSheet }),
    setExpressiveTheme: (expressiveTheme) => {
      try {
        localStorage.setItem(STORAGE_THEME_KEY, expressiveTheme);
      } catch {
        // ignore
      }
      set({ expressiveTheme });
    },
    triggerCanvasReplay: () => set((s) => ({ canvasReplayTick: s.canvasReplayTick + 1 })),
    setGitHubModalOpen: (githubModalOpen) => set({ githubModalOpen }),
    setImportModalOpen: (importModalOpen) => set({ importModalOpen }),
    setExportModalOpen: (exportModalOpen) => set({ exportModalOpen }),
    setStagedImportFiles: (stagedImportFiles) => set({ stagedImportFiles }),

    updateNodeMeta: (nodeId, patch) => {
      mutateActivePageRoot((root) =>
        updateNodeTree(root, nodeId, (node) => ({ ...node, ...patch }))
      );
    },

    updateNodeStyle: (nodeId, patch, bpOverride, stateOverride) => {
      const bp = bpOverride ?? get().breakpoint;
      const st = stateOverride ?? get().elementState;
      mutateActivePageRoot((root) =>
        updateNodeTree(root, nodeId, (node) => {
          const prevBp = node.styles[bp] ?? {};
          const prevState = prevBp[st] ?? {};
          const merged: Partial<StyleProps> = { ...prevState, ...patch };
          for (const key of Object.keys(merged) as (keyof StyleProps)[]) {
            if (merged[key] === "" || merged[key] === undefined) {
              delete merged[key];
            }
          }
          return {
            ...node,
            styles: {
              ...node.styles,
              [bp]: {
                ...prevBp,
                [st]: merged,
              },
            },
          };
        })
      );
    },

    clearNodeBreakpointState: (nodeId, bp, st) => {
      mutateActivePageRoot((root) =>
        updateNodeTree(root, nodeId, (node) => {
          const nextBp = { ...(node.styles[bp] ?? {}) };
          delete nextBp[st];
          return {
            ...node,
            styles: {
              ...node.styles,
              [bp]: nextBp,
            },
          };
        })
      );
    },

    addElementFromTemplate: (templateId, parentId) => {
      const tpl = ELEMENT_TEMPLATES.find((t) => t.id === templateId);
      if (!tpl) return;
      const newNode = tpl.create();
      const { project, activePageId, selectedNodeId } = get();
      const activePage = project.pages.find((p) => p.id === activePageId);
      if (!activePage) return;

      const targetParentId = (() => {
        if (parentId) return parentId;
        if (selectedNodeId) {
          const sel = findNodeById(activePage.root, selectedNodeId);
          if (sel && ["page", "section", "container", "grid", "tile", "card"].includes(sel.type)) {
            return sel.id;
          }
        }
        return activePage.root.id;
      })();

      mutateActivePageRoot((root) =>
        updateNodeTree(root, targetParentId, (parent) => ({
          ...parent,
          children: [...parent.children, newNode],
        }))
      );
      set({ selectedNodeId: newNode.id });
    },

    duplicateSelectedNode: (nodeId) => {
      const page = get().project.pages.find((p) => p.id === get().activePageId);
      if (!page || page.root.id === nodeId) return;
      const target = findNodeById(page.root, nodeId);
      if (!target) return;
      const dup = duplicateNodeDeep(target);

      const insertAfter = (node: StudioNode): StudioNode => {
        const idx = node.children.findIndex((c) => c.id === nodeId);
        if (idx !== -1) {
          const copy = [...node.children];
          copy.splice(idx + 1, 0, dup);
          return { ...node, children: copy };
        }
        return { ...node, children: node.children.map(insertAfter) };
      };

      mutateActivePageRoot(insertAfter);
      set({ selectedNodeId: dup.id });
    },

    deleteNode: (nodeId) => {
      const page = get().project.pages.find((p) => p.id === get().activePageId);
      if (!page || page.root.id === nodeId) return;
      mutateActivePageRoot((root) => removeNodeFromTree(root, nodeId));
      set({ selectedNodeId: page.root.id });
    },

    moveNode: (nodeId, direction) => {
      mutateActivePageRoot((root) => moveNodeInTree(root, nodeId, direction));
    },

    reorderNode: (draggedId, targetId, position) => {
      const page = get().project.pages.find((p) => p.id === get().activePageId);
      if (!page || page.root.id === draggedId) return;
      mutateActivePageRoot((root) => reorderNodeInTree(root, draggedId, targetId, position));
    },

    setDesignToken: (key, value) => {
      const normalized = key.startsWith("--") ? key : `--${key}`;
      const proj = get().project;
      commitProject({ ...proj, tokens: { ...proj.tokens, [normalized]: value } }, true);
    },

    deleteDesignToken: (key) => {
      const proj = get().project;
      const next = { ...proj.tokens };
      delete next[key];
      commitProject({ ...proj, tokens: next }, true);
    },

    addAnimation: (nodeId, binding) => {
      const full: AnimationBinding = { ...binding, id: createNodeId("anim") };
      mutateActivePageRoot((root) =>
        updateNodeTree(root, nodeId, (node) => ({
          ...node,
          animations: [...node.animations, full],
        }))
      );
    },

    updateAnimation: (nodeId, animId, patch) => {
      mutateActivePageRoot((root) =>
        updateNodeTree(root, nodeId, (node) => ({
          ...node,
          animations: node.animations.map((a) => (a.id === animId ? { ...a, ...patch } : a)),
        }))
      );
    },

    removeAnimation: (nodeId, animId) => {
      mutateActivePageRoot((root) =>
        updateNodeTree(root, nodeId, (node) => ({
          ...node,
          animations: node.animations.filter((a) => a.id !== animId),
        }))
      );
    },

    undo: () => {
      const { historyPast, historyFuture, project } = get();
      if (historyPast.length === 0) return;
      const previous = historyPast[historyPast.length - 1];
      const nextPast = historyPast.slice(0, -1);
      persistProject(previous);
      set({
        project: previous,
        historyPast: nextPast,
        historyFuture: [cloneProject(project), ...historyFuture].slice(0, 40),
        activePageId: previous.pages[0].id,
      });
    },

    redo: () => {
      const { historyPast, historyFuture, project } = get();
      if (historyFuture.length === 0) return;
      const next = historyFuture[0];
      const nextFuture = historyFuture.slice(1);
      persistProject(next);
      set({
        project: next,
        historyPast: [...historyPast, cloneProject(project)].slice(-40),
        historyFuture: nextFuture,
        activePageId: next.pages[0].id,
      });
    },

    setGitHubSession: (token, user) => {
      try {
        localStorage.setItem(STORAGE_GH_TOKEN_KEY, token);
      } catch {
        // ignore
      }
      set({ githubToken: token, githubUser: user });
    },

    logoutGitHub: () => {
      try {
        localStorage.removeItem(STORAGE_GH_TOKEN_KEY);
      } catch {
        // ignore
      }
      set({ githubToken: "", githubUser: null });
    },

    setLinkedGithub: (linkedGithub) => {
      const proj = get().project;
      commitProject({ ...proj, linkedGithub }, false);
    },

    setCollabModalOpen: (collabModalOpen) => set({ collabModalOpen }),

    setCollabDisplayName: (collabDisplayName) => {
      try {
        localStorage.setItem(STORAGE_COLLAB_NAME_KEY, collabDisplayName);
      } catch {
        // ignore
      }
      set({ collabDisplayName });
      activeRoomSession?.updatePresence({ name: collabDisplayName });
    },

    startOrJoinRoom: async (explicitRoomId) => {
      const targetRoom = explicitRoomId?.trim() || generateRoomId();
      const seedIfEmpty = !explicitRoomId?.trim();
      if (activeRoomSession) {
        await activeRoomSession.disconnect();
        activeRoomSession = null;
      }

      const displayName = get().githubUser?.login || get().collabDisplayName || "Creator";
      set({
        collabRoomId: targetRoom,
        collabStatus: "connecting",
        collabError: null,
      });

      try {
        const session = new RealtimeRoomSession(targetRoom, displayName, {
          onRemoteProject: (remoteProj) => {
            applyingRemoteUpdate = true;
            try {
              const current = get().project;
              const merged: StudioProject = {
                ...remoteProj,
                assets: current.assets,
                linkedGithub: remoteProj.linkedGithub
                  ? {
                      ...remoteProj.linkedGithub,
                      originalFiles: current.linkedGithub?.originalFiles,
                    }
                  : undefined,
              };
              const activeId = get().activePageId;
              const hasActive = merged.pages.some((p) => p.id === activeId);
              persistProject(merged);
              set({
                project: merged,
                activePageId: hasActive ? activeId : merged.pages[0].id,
              });
            } finally {
              applyingRemoteUpdate = false;
            }
          },
          onPeersChange: (peers) => set({ collabPeers: peers }),
          onStatusChange: (status, message) =>
            set({
              collabStatus: status,
              collabError: message ?? null,
            }),
        });

        activeRoomSession = session;
        set({ collabSelfClientId: session.clientId });

        const url = new URL(window.location.href);
        url.searchParams.set("room", targetRoom);
        window.history.replaceState(null, "", url.toString());

        await session.connect(get().project, seedIfEmpty);
        await session.updatePresence({
          selectedNodeId: get().selectedNodeId,
          breakpoint: get().breakpoint,
          name: displayName,
        });
        return targetRoom;
      } catch (err) {
        set({
          collabStatus: "error",
          collabError: err instanceof Error ? err.message : "Failed to join room.",
        });
        return null;
      }
    },

    leaveRoom: async () => {
      if (activeRoomSession) {
        await activeRoomSession.disconnect();
        activeRoomSession = null;
      }
      const url = new URL(window.location.href);
      url.searchParams.delete("room");
      window.history.replaceState(null, "", url.toString());
      set({
        collabRoomId: null,
        collabStatus: "idle",
        collabError: null,
        collabPeers: [],
        collabSelfClientId: null,
      });
    },
  };
});
