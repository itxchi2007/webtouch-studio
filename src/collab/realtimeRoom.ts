import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import * as Y from "yjs";
import type { Breakpoint, StudioProject } from "../engine";
import { createSupabaseRoomClient } from "./supabaseClient";
import { syncProjectToYDoc, yDocToProject } from "./yjsProject";

export interface CollabPeer {
  clientId: string;
  name: string;
  color: string;
  selectedNodeId: string | null;
  breakpoint: Breakpoint;
}

const PEER_COLORS = [
  "#38bdf8",
  "#fb7185",
  "#34d399",
  "#fbbf24",
  "#c084fc",
  "#fb923c",
];

function uint8ToBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function base64ToUint8(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

export function generateRoomId(): string {
  return `wt-${Math.random().toString(36).slice(2, 8)}`;
}

export interface RoomSessionCallbacks {
  onRemoteProject: (project: StudioProject) => void;
  onPeersChange: (peers: CollabPeer[]) => void;
  onStatusChange: (status: "connecting" | "connected" | "error", message?: string) => void;
}

export class RealtimeRoomSession {
  readonly roomId: string;
  readonly clientId: string;
  readonly peerColor: string;
  private peerName: string;
  private selectedNodeId: string | null = null;
  private breakpoint: Breakpoint = "desktop";

  private ydoc = new Y.Doc();
  private supabase: SupabaseClient;
  private channel: RealtimeChannel | null = null;
  private callbacks: RoomSessionCallbacks;
  private persistTimer: number | null = null;
  private disposed = false;

  constructor(
    roomId: string,
    peerName: string,
    callbacks: RoomSessionCallbacks
  ) {
    const client = createSupabaseRoomClient();
    if (!client) {
      throw new Error("Supabase URL and Anon Key are required for real-time collaboration.");
    }
    this.supabase = client;
    this.roomId = roomId;
    this.peerName = peerName || "Collaborator";
    this.clientId = `u-${Math.random().toString(36).slice(2, 10)}`;
    this.peerColor = PEER_COLORS[Math.floor(Math.random() * PEER_COLORS.length)];
    this.callbacks = callbacks;
  }

  async connect(initialProject: StudioProject, seedIfEmpty: boolean): Promise<void> {
    this.callbacks.onStatusChange("connecting");

    // 1. Try loading persisted room state from Supabase Postgres (if table exists)
    let loadedFromDb = false;
    try {
      const { data } = await this.supabase
        .from("webtouch_rooms")
        .select("state_b64")
        .eq("room_id", this.roomId)
        .maybeSingle();

      if (data?.state_b64) {
        Y.applyUpdate(this.ydoc, base64ToUint8(data.state_b64), "remote");
        const restored = yDocToProject(this.ydoc);
        if (restored) {
          loadedFromDb = true;
          this.callbacks.onRemoteProject(restored);
        }
      }
    } catch {
      // Realtime Broadcast still works even if SQL table hasn't been created yet
    }

    if (!loadedFromDb && seedIfEmpty) {
      syncProjectToYDoc(this.ydoc, initialProject, "seed");
      this.scheduleCloudPersist();
    }

    // 2. Listen for local Y.Doc changes -> broadcast to teammates
    this.ydoc.on("update", (update: Uint8Array, origin: unknown) => {
      if (origin === "remote" || origin === "seed" || this.disposed) return;
      this.channel?.send({
        type: "broadcast",
        event: "yjs-update",
        payload: { sender: this.clientId, update: uint8ToBase64(update) },
      });
      this.scheduleCloudPersist();
    });

    // 3. Join Supabase Realtime channel
    const channel = this.supabase.channel(`webtouch-room:${this.roomId}`, {
      config: {
        broadcast: { self: false },
        presence: { key: this.clientId },
      },
    });

    channel
      .on("broadcast", { event: "yjs-update" }, ({ payload }) => {
        if (!payload?.update || payload.sender === this.clientId) return;
        Y.applyUpdate(this.ydoc, base64ToUint8(String(payload.update)), "remote");
        const nextProj = yDocToProject(this.ydoc);
        if (nextProj) this.callbacks.onRemoteProject(nextProj);
      })
      .on("broadcast", { event: "yjs-sync-req" }, ({ payload }) => {
        if (payload?.sender === this.clientId) return;
        const fullState = Y.encodeStateAsUpdate(this.ydoc);
        if (fullState.length > 0) {
          channel.send({
            type: "broadcast",
            event: "yjs-sync-res",
            payload: { target: payload?.sender, update: uint8ToBase64(fullState) },
          });
        }
      })
      .on("broadcast", { event: "yjs-sync-res" }, ({ payload }) => {
        if (payload?.target && payload.target !== this.clientId) return;
        if (!payload?.update) return;
        Y.applyUpdate(this.ydoc, base64ToUint8(String(payload.update)), "remote");
        const nextProj = yDocToProject(this.ydoc);
        if (nextProj) this.callbacks.onRemoteProject(nextProj);
      })
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState<CollabPeer>();
        const peers: CollabPeer[] = [];
        for (const entries of Object.values(state)) {
          for (const item of entries) {
            if (item && item.clientId) peers.push(item);
          }
        }
        this.callbacks.onPeersChange(peers);
      });

    this.channel = channel;
    channel.subscribe(async (status) => {
      if (this.disposed) return;
      if (status === "SUBSCRIBED") {
        await this.trackPresence();
        channel.send({
          type: "broadcast",
          event: "yjs-sync-req",
          payload: { sender: this.clientId },
        });
        this.callbacks.onStatusChange("connected");
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        this.callbacks.onStatusChange("error", "Realtime connection lost. Check Supabase keys.");
      }
    });
  }

  pushLocalProject(project: StudioProject): void {
    if (this.disposed) return;
    syncProjectToYDoc(this.ydoc, project, "local");
  }

  async updatePresence(patch: Partial<Pick<CollabPeer, "selectedNodeId" | "breakpoint" | "name">>): Promise<void> {
    if (patch.selectedNodeId !== undefined) this.selectedNodeId = patch.selectedNodeId;
    if (patch.breakpoint !== undefined) this.breakpoint = patch.breakpoint;
    if (patch.name !== undefined) this.peerName = patch.name;
    await this.trackPresence();
  }

  private async trackPresence(): Promise<void> {
    if (!this.channel || this.disposed) return;
    try {
      await this.channel.track({
        clientId: this.clientId,
        name: this.peerName,
        color: this.peerColor,
        selectedNodeId: this.selectedNodeId,
        breakpoint: this.breakpoint,
      });
    } catch {
      // ignore transient presence errors
    }
  }

  private scheduleCloudPersist(): void {
    if (this.persistTimer) window.clearTimeout(this.persistTimer);
    this.persistTimer = window.setTimeout(async () => {
      if (this.disposed) return;
      try {
        const proj = yDocToProject(this.ydoc);
        const stateB64 = uint8ToBase64(Y.encodeStateAsUpdate(this.ydoc));
        await this.supabase.from("webtouch_rooms").upsert({
          room_id: this.roomId,
          project_name: proj?.name ?? "Shared Workspace",
          state_b64: stateB64,
          updated_at: new Date().toISOString(),
        });
      } catch {
        // ignore if DB table wasn't created yet
      }
    }, 1200);
  }

  async disconnect(): Promise<void> {
    this.disposed = true;
    if (this.persistTimer) window.clearTimeout(this.persistTimer);
    if (this.channel) {
      await this.supabase.removeChannel(this.channel);
      this.channel = null;
    }
    this.ydoc.destroy();
  }
}
