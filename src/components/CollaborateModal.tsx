import React, { useState } from "react";
import {
  Check,
  Copy,
  Database,
  ExternalLink,
  Link2,
  Loader2,
  LogOut,
  Radio,
  Users,
  X,
} from "lucide-react";
import {
  getSupabaseConfig,
  saveSupabaseConfig,
  SUPABASE_SETUP_SQL,
} from "../collab";
import { useStudioStore } from "../store/studioStore";

function extractRoomId(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return "";
  try {
    const u = new URL(trimmed);
    const param = u.searchParams.get("room");
    if (param) return param.trim();
  } catch {
    // plain room code
  }
  return trimmed;
}

export const CollaborateModal: React.FC = () => {
  const open = useStudioStore((s) => s.collabModalOpen);
  const setOpen = useStudioStore((s) => s.setCollabModalOpen);
  const collabRoomId = useStudioStore((s) => s.collabRoomId);
  const collabStatus = useStudioStore((s) => s.collabStatus);
  const collabError = useStudioStore((s) => s.collabError);
  const collabDisplayName = useStudioStore((s) => s.collabDisplayName);
  const collabPeers = useStudioStore((s) => s.collabPeers);
  const collabSelfClientId = useStudioStore((s) => s.collabSelfClientId);

  const setCollabDisplayName = useStudioStore((s) => s.setCollabDisplayName);
  const startOrJoinRoom = useStudioStore((s) => s.startOrJoinRoom);
  const leaveRoom = useStudioStore((s) => s.leaveRoom);

  const existingCfg = getSupabaseConfig();
  const [sbUrl, setSbUrl] = useState(existingCfg.url);
  const [sbKey, setSbKey] = useState(existingCfg.anonKey);
  const [showSetup, setShowSetup] = useState(!existingCfg.url || !existingCfg.anonKey);
  const [copiedSql, setCopiedSql] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [joinCode, setJoinCode] = useState("");

  if (!open) return null;

  const isConfigured = Boolean((existingCfg.url || sbUrl.trim()) && (existingCfg.anonKey || sbKey.trim()));
  const inviteUrl = collabRoomId
    ? `${window.location.origin}/?room=${encodeURIComponent(collabRoomId)}`
    : "";

  const handleSaveSupabase = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sbUrl.trim() || !sbKey.trim()) return;
    saveSupabaseConfig(sbUrl, sbKey);
    setShowSetup(false);
  };

  const handleStartRoom = async () => {
    const roomId = await startOrJoinRoom();
    if (roomId) {
      const link = `${window.location.origin}/?room=${encodeURIComponent(roomId)}`;
      navigator.clipboard?.writeText(link).catch(() => {});
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = extractRoomId(joinCode);
    if (!code) return;
    await startOrJoinRoom(code);
  };

  const handleCopyInvite = async () => {
    if (!inviteUrl) return;
    await navigator.clipboard.writeText(inviteUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-3 sm:p-6">
      <div className="w-full max-w-xl max-h-[90vh] flex flex-col rounded-[28px] m3-card shadow-2xl overflow-hidden text-zinc-100">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-2xl m3-tonal">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold">Live Multiplayer Workspace</h2>
              <p className="text-[11px] text-zinc-400">
                Co-edit this website in real time across different PCs &amp; phones
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Close live collaboration modal"
            onClick={() => setOpen(false)}
            className="p-2 rounded-full bg-white/5 hover:bg-white/10 text-zinc-300 m3-spring"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 flex-1 overflow-y-auto space-y-4">
          {collabError && (
            <div className="px-4 py-2.5 rounded-2xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-200">
              {collabError}
            </div>
          )}

          {/* Display Name */}
          <div className="p-3.5 rounded-2xl m3-elevated space-y-1.5">
            <label className="block text-[11px] font-semibold text-zinc-300">
              Your Name (shown to teammates)
            </label>
            <input
              type="text"
              value={collabDisplayName}
              onChange={(e) => setCollabDisplayName(e.target.value)}
              placeholder="e.g. Ram"
              className="w-full px-3 py-2 rounded-xl bg-black/30 border border-white/10 focus:border-[var(--m3-primary)] focus:outline-none text-xs text-white"
            />
          </div>

          {/* Supabase Setup */}
          {showSetup || !isConfigured ? (
            <form onSubmit={handleSaveSupabase} className="p-4 rounded-2xl m3-elevated border border-[var(--m3-primary)]/35 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Database className="w-4 h-4" style={{ color: "var(--m3-primary)" }} />
                  One-Time Supabase Realtime Setup (Free)
                </span>
                <a
                  href="https://supabase.com/dashboard"
                  target="_blank"
                  rel="noreferrer"
                  className="text-[11px] underline inline-flex items-center gap-1"
                  style={{ color: "var(--m3-primary)" }}
                >
                  Open Supabase <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              <ol className="text-[11px] text-zinc-300 space-y-1 list-decimal list-inside">
                <li>Create a free project on Supabase</li>
                <li>Open <strong>SQL Editor</strong> and run this table snippet once:</li>
              </ol>

              <div className="relative">
                <pre className="p-2.5 rounded-xl bg-black/45 border border-white/10 text-[10px] font-mono text-zinc-300 overflow-x-auto max-h-32">
                  {SUPABASE_SETUP_SQL}
                </pre>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(SUPABASE_SETUP_SQL);
                    setCopiedSql(true);
                    setTimeout(() => setCopiedSql(false), 1600);
                  }}
                  className="absolute top-2 right-2 px-2.5 py-1 rounded-full m3-tonal text-[10px] font-semibold inline-flex items-center gap-1"
                >
                  {copiedSql ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  {copiedSql ? "Copied SQL" : "Copy SQL"}
                </button>
              </div>

              <div className="space-y-2">
                <input
                  type="url"
                  required
                  value={sbUrl}
                  onChange={(e) => setSbUrl(e.target.value)}
                  placeholder="Project URL (https://xxxxx.supabase.co)"
                  className="w-full px-3 py-2 rounded-xl bg-black/35 border border-white/10 text-xs font-mono"
                />
                <input
                  type="password"
                  required
                  value={sbKey}
                  onChange={(e) => setSbKey(e.target.value)}
                  placeholder="Anon / Publishable Key (eyJ...)"
                  className="w-full px-3 py-2 rounded-xl bg-black/35 border border-white/10 text-xs font-mono"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-full m3-primary-btn text-xs"
              >
                Save &amp; Enable Live Multiplayer
              </button>
              <p className="text-[10px] text-zinc-400 text-center">
                Tip: Add <code>VITE_SUPABASE_URL</code> &amp; <code>VITE_SUPABASE_ANON_KEY</code> to Vercel so teammates never need to enter them!
              </p>
            </form>
          ) : collabRoomId ? (
            /* Active Live Room */
            <div className="space-y-3">
              <div className="p-4 rounded-2xl m3-tonal space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Radio className="w-4 h-4 text-emerald-300 animate-pulse" />
                    <span className="text-xs font-bold">
                      {collabStatus === "connecting" ? "Connecting to room..." : `Live Room: ${collabRoomId}`}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={leaveRoom}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/20 hover:bg-rose-500/35 text-rose-200 text-[11px] font-semibold"
                  >
                    <LogOut className="w-3 h-3" />
                    Leave
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={inviteUrl}
                    className="flex-1 px-3 py-2 rounded-full bg-black/35 border border-white/15 text-[11px] font-mono text-zinc-100"
                  />
                  <button
                    type="button"
                    onClick={handleCopyInvite}
                    className="px-4 py-2 rounded-full m3-primary-btn text-xs inline-flex items-center gap-1.5 shrink-0"
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedLink ? "Copied!" : "Copy Link"}
                  </button>
                </div>
              </div>

              {/* Online Collaborators */}
              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Online Right Now ({collabPeers.length})
                </div>
                <div className="space-y-1.5">
                  {collabPeers.map((peer) => (
                    <div
                      key={peer.clientId}
                      className="flex items-center justify-between px-3.5 py-2.5 rounded-2xl m3-elevated text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: peer.color }}
                        />
                        <span className="font-semibold text-white">
                          {peer.name}
                          {peer.clientId === collabSelfClientId ? " (You)" : ""}
                        </span>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-white/5 text-[10px] text-zinc-300 capitalize">
                        Viewing {peer.breakpoint === "desktop" ? "PC" : peer.breakpoint === "tablet" ? "Tablet" : "Phone"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            /* Start or Join Room */
            <div className="space-y-3">
              <button
                type="button"
                disabled={collabStatus === "connecting"}
                onClick={handleStartRoom}
                className="w-full py-3 rounded-full m3-primary-btn text-xs flex items-center justify-center gap-2 shadow-lg"
              >
                {collabStatus === "connecting" ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Link2 className="w-4 h-4" />
                )}
                Start Live Session &amp; Copy Invite Link
              </button>

              <form onSubmit={handleJoinRoom} className="p-3.5 rounded-2xl m3-elevated space-y-2">
                <label className="block text-[11px] font-semibold text-zinc-300">
                  Or Join a Teammate&apos;s Room
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value)}
                    placeholder="Paste invite link or room ID (wt-xxxxxx)"
                    className="flex-1 px-3 py-2 rounded-full bg-black/30 border border-white/10 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={!joinCode.trim()}
                    className="px-4 py-2 rounded-full m3-tonal text-xs font-semibold disabled:opacity-40"
                  >
                    Join
                  </button>
                </div>
              </form>

              {!existingCfg.fromEnv && (
                <button
                  type="button"
                  onClick={() => setShowSetup(true)}
                  className="w-full text-center text-[11px] text-zinc-400 hover:text-zinc-200 underline"
                >
                  Change Supabase URL / Key
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
