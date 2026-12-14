import { describe, expect, it } from "vitest";
import * as Y from "yjs";
import { createStarterProject } from "../../engine";
import { syncProjectToYDoc, yDocToProject } from "../yjsProject";

describe("Yjs CRDT StudioProject Sync", () => {
  it("merges concurrent edits from two users on different elements without overwriting", () => {
    const base = createStarterProject();

    const docA = new Y.Doc();
    const docB = new Y.Doc();

    syncProjectToYDoc(docA, base, "seed");
    Y.applyUpdate(docB, Y.encodeStateAsUpdate(docA), "remote");

    // User A edits Hero Headline text
    const projA = yDocToProject(docA)!;
    const headlineA = projA.pages[0].root.children[0].children[1];
    headlineA.textContent = "Edited By User A";
    syncProjectToYDoc(docA, projA, "local");

    // Simultaneously, User B edits Primary CTA button color & mobile font size
    const projB = yDocToProject(docB)!;
    const ctaB = projB.pages[0].root.children[0].children[3];
    ctaB.styles.desktop.default = {
      ...ctaB.styles.desktop.default,
      backgroundColor: "#10b981",
      backgroundImage: "",
    };
    ctaB.styles.mobile.default = { fontSize: "13px" };
    syncProjectToYDoc(docB, projB, "local");

    // Exchange updates
    const updateFromA = Y.encodeStateAsUpdate(docA);
    const updateFromB = Y.encodeStateAsUpdate(docB);
    Y.applyUpdate(docA, updateFromB, "remote");
    Y.applyUpdate(docB, updateFromA, "remote");

    const mergedA = yDocToProject(docA)!;
    const mergedB = yDocToProject(docB)!;

    expect(mergedA.pages[0].root.children[0].children[1].textContent).toBe("Edited By User A");
    expect(mergedA.pages[0].root.children[0].children[3].styles.desktop.default?.backgroundColor).toBe("#10b981");
    expect(mergedA.pages[0].root.children[0].children[3].styles.mobile.default?.fontSize).toBe("13px");

    expect(mergedB.pages[0].root.children[0].children[1].textContent).toBe("Edited By User A");
    expect(mergedB.pages[0].root.children[0].children[3].styles.desktop.default?.backgroundColor).toBe("#10b981");
  });
});
