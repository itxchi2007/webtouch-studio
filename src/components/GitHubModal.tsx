import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  Copy,
  DownloadCloud,
  ExternalLink,
  FolderGit2,
  GitBranch,
  GitCommitHorizontal,
  Github,
  Globe,
  KeyRound,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import {
  generateAllAnimationKeyframesCss,
  generateBindingCss,
} from "../animations";
import { exportStudioProject, importWebsiteFromFiles } from "../engine";
import {
  createBranch,
  createRepo,
  deleteRepo,
  enableGitHubPages,
  getPagesStatus,
  listBranches,
  listCommits,
  listUserRepos,
  pullRepoWebsite,
  pushRepoWebsite,
  validateTokenAndGetUser,
  type GitHubBranch,
  type GitHubCommit,
  type GitHubPagesStatus,
  type GitHubRepo,
} from "../github";
import { useStudioStore } from "../store/studioStore";

const CLIENT_ID_STORAGE_KEY = "webtouch.ghOAuthClientId.v1";

interface DeviceFlowState {
  deviceCode: string;
  userCode: string;
  verificationUri: string;
  intervalSec: number;
}

export const GitHubModal: React.FC = () => {
  const open = useStudioStore((s) => s.githubModalOpen);
  const setOpen = useStudioStore((s) => s.setGitHubModalOpen);
  const project = useStudioStore((s) => s.project);
  const setProject = useStudioStore((s) => s.setProject);
  const githubToken = useStudioStore((s) => s.githubToken);
  const githubUser = useStudioStore((s) => s.githubUser);
  const setGitHubSession = useStudioStore((s) => s.setGitHubSession);
  const logoutGitHub = useStudioStore((s) => s.logoutGitHub);
  const setLinkedGithub = useStudioStore((s) => s.setLinkedGithub);

  const [clientId, setClientId] = useState(() => {
    try {
      return localStorage.getItem(CLIENT_ID_STORAGE_KEY) ?? "";
    } catch {
      return "";
    }
  });
  const [serverHasClientId, setServerHasClientId] = useState(false);
  const [oauthRedirectReady, setOauthRedirectReady] = useState(false);
  const [deviceFlow, setDeviceFlow] = useState<DeviceFlowState | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [showPatFallback, setShowPatFallback] = useState(false);
  const [tokenInput, setTokenInput] = useState(githubToken);

  const [authLoading, setAuthLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [repos, setRepos] = useState<GitHubRepo[]>([]);
  const [reposLoading, setReposLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [visibility, setVisibility] = useState<"all" | "public" | "private">("all");

  const [selectedRepo, setSelectedRepo] = useState<GitHubRepo | null>(null);
  const [branches, setBranches] = useState<GitHubBranch[]>([]);
  const [activeBranch, setActiveBranch] = useState("");
  const [commits, setCommits] = useState<GitHubCommit[]>([]);
  const [pagesStatus, setPagesStatus] = useState<GitHubPagesStatus | null>(null);
  const [newBranchName, setNewBranchName] = useState("");

  const [showCreateRepo, setShowCreateRepo] = useState(false);
  const [newRepoName, setNewRepoName] = useState("");
  const [newRepoDesc, setNewRepoDesc] = useState("");
  const [newRepoPrivate, setNewRepoPrivate] = useState(false);

  const [commitMessage, setCommitMessage] = useState("Update website via WebTouch Studio");
  const [syncBusy, setSyncBusy] = useState<"pull" | "push" | "pages" | null>(null);
  const [lastCommitUrl, setLastCommitUrl] = useState<string | null>(null);

  const pollTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (pollTimerRef.current) window.clearTimeout(pollTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!open) {
      if (pollTimerRef.current) window.clearTimeout(pollTimerRef.current);
      return;
    }
    setErrorMsg(null);
    setStatusMsg(null);

    fetch("/api/github/oauth/config")
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg: { clientId?: string; oauthRedirectReady?: boolean } | null) => {
        if (cfg?.clientId) {
          setServerHasClientId(true);
          setClientId((prev) => prev || cfg.clientId!);
        }
        if (cfg?.oauthRedirectReady) {
          setOauthRedirectReady(true);
        }
      })
      .catch(() => {});

    if (githubToken && !githubUser) {
      void handleSignInWithAccessToken(githubToken);
    } else if (githubToken && githubUser && repos.length === 0) {
      void loadRepos(githubToken);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  async function handleSignInWithAccessToken(tokenToUse: string) {
    const clean = tokenToUse.trim();
    if (!clean) return;
    setAuthLoading(true);
    setErrorMsg(null);
    try {
      const user = await validateTokenAndGetUser(clean);
      setGitHubSession(clean, user);
      setDeviceFlow(null);
      setStatusMsg(`Signed in as @${user.login}`);
      await loadRepos(clean);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to verify GitHub login.");
    } finally {
      setAuthLoading(false);
    }
  }

  async function startOAuthDeviceLogin() {
    if (oauthRedirectReady) {
      window.location.href = "/api/github/oauth/login";
      return;
    }
    const cid = clientId.trim();
    if (!cid && !serverHasClientId) {
      setErrorMsg("Enter your GitHub OAuth App Client ID once to enable 1-click Sign in with GitHub.");
      return;
    }
    if (cid) {
      try {
        localStorage.setItem(CLIENT_ID_STORAGE_KEY, cid);
      } catch {
        // ignore
      }
    }

    setAuthLoading(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/github/oauth/device/code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientId: cid, scope: "repo read:user" }),
      });
      const data = (await res.json()) as {
        device_code?: string;
        user_code?: string;
        verification_uri?: string;
        interval?: number;
        error?: string;
        error_description?: string;
      };
      if (!res.ok || !data.device_code || !data.user_code) {
        throw new Error(data.error_description || data.error || "Could not start GitHub OAuth flow.");
      }

      const flow: DeviceFlowState = {
        deviceCode: data.device_code,
        userCode: data.user_code,
        verificationUri: data.verification_uri || "https://github.com/login/device",
        intervalSec: Math.max(5, data.interval ?? 5),
      };
      setDeviceFlow(flow);
      setAuthLoading(false);

      // Copy code automatically if permitted & start polling
      navigator.clipboard?.writeText(flow.userCode).catch(() => {});
      pollDeviceToken(cid, flow);
    } catch (err) {
      setAuthLoading(false);
      setErrorMsg(err instanceof Error ? err.message : "Failed to initiate GitHub OAuth.");
    }
  }

  function pollDeviceToken(cid: string, flow: DeviceFlowState) {
    if (pollTimerRef.current) window.clearTimeout(pollTimerRef.current);
    pollTimerRef.current = window.setTimeout(async () => {
      try {
        const res = await fetch("/api/github/oauth/device/token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ clientId: cid, deviceCode: flow.deviceCode }),
        });
        const data = (await res.json()) as {
          access_token?: string;
          error?: string;
          error_description?: string;
        };
        if (data.access_token) {
          await handleSignInWithAccessToken(data.access_token);
          return;
        }
        if (data.error === "authorization_pending") {
          pollDeviceToken(cid, flow);
          return;
        }
        if (data.error === "slow_down") {
          pollDeviceToken(cid, { ...flow, intervalSec: flow.intervalSec + 5 });
          return;
        }
        setDeviceFlow(null);
        setErrorMsg(data.error_description || data.error || "GitHub authorization cancelled or expired.");
      } catch {
        pollDeviceToken(cid, flow);
      }
    }, flow.intervalSec * 1000);
  }

  async function loadRepos(tokenToUse = githubToken) {
    if (!tokenToUse) return;
    setReposLoading(true);
    setErrorMsg(null);
    try {
      const list = await listUserRepos(tokenToUse, { sort: "updated" });
      setRepos(list);
      if (!selectedRepo && project.linkedGithub) {
        const match = list.find(
          (r) => r.owner === project.linkedGithub?.owner && r.name === project.linkedGithub?.repo
        );
        if (match) void openRepoDetails(match, project.linkedGithub.branch, tokenToUse);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load repositories.");
    } finally {
      setReposLoading(false);
    }
  }

  async function openRepoDetails(repo: GitHubRepo, preferredBranch?: string, tokenToUse = githubToken) {
    setSelectedRepo(repo);
    const branchToUse = preferredBranch || repo.defaultBranch;
    setActiveBranch(branchToUse);
    setErrorMsg(null);
    setLastCommitUrl(null);
    try {
      const [brList, cmList, pg] = await Promise.all([
        listBranches(tokenToUse, repo.owner, repo.name),
        listCommits(tokenToUse, repo.owner, repo.name, branchToUse, 8).catch(() => []),
        getPagesStatus(tokenToUse, repo.owner, repo.name).catch(() => ({ enabled: false })),
      ]);
      setBranches(brList);
      setCommits(cmList);
      setPagesStatus(pg);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load repository details.");
    }
  }

  async function handleBranchChange(branchName: string) {
    if (!selectedRepo) return;
    setActiveBranch(branchName);
    try {
      const cmList = await listCommits(githubToken, selectedRepo.owner, selectedRepo.name, branchName, 8);
      setCommits(cmList);
    } catch {
      setCommits([]);
    }
  }

  async function handleCreateBranch() {
    if (!selectedRepo || !newBranchName.trim()) return;
    const base = branches.find((b) => b.name === activeBranch) ?? branches[0];
    if (!base) return;
    setErrorMsg(null);
    try {
      const created = await createBranch(
        githubToken,
        selectedRepo.owner,
        selectedRepo.name,
        newBranchName.trim(),
        base.commitSha
      );
      setBranches((prev) => [...prev, created]);
      setActiveBranch(created.name);
      setNewBranchName("");
      setStatusMsg(`Created branch '${created.name}'.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to create branch.");
    }
  }

  async function handleCreateRepo(e: React.FormEvent) {
    e.preventDefault();
    if (!newRepoName.trim()) return;
    setErrorMsg(null);
    try {
      const created = await createRepo(githubToken, {
        name: newRepoName.trim(),
        description: newRepoDesc.trim(),
        isPrivate: newRepoPrivate,
        autoInit: true,
      });
      setRepos((prev) => [created, ...prev]);
      setShowCreateRepo(false);
      setNewRepoName("");
      setNewRepoDesc("");
      setStatusMsg(`Created repository '${created.fullName}'.`);
      await openRepoDetails(created);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to create repository.");
    }
  }

  async function handleDeleteRepo(repo: GitHubRepo) {
    if (!window.confirm(`Permanently delete ${repo.fullName} on GitHub? This cannot be undone.`)) {
      return;
    }
    setErrorMsg(null);
    try {
      await deleteRepo(githubToken, repo.owner, repo.name);
      setRepos((prev) => prev.filter((r) => r.id !== repo.id));
      if (selectedRepo?.id === repo.id) setSelectedRepo(null);
      setStatusMsg(`Deleted ${repo.fullName}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to delete repository.");
    }
  }

  async function handlePullWebsite() {
    if (!selectedRepo) return;
    setSyncBusy("pull");
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const result = await pullRepoWebsite(
        githubToken,
        selectedRepo.owner,
        selectedRepo.name,
        activeBranch || selectedRepo.defaultBranch
      );
      const imported = importWebsiteFromFiles(result.files, selectedRepo.name, result.assets ?? {});
      imported.linkedGithub = {
        owner: selectedRepo.owner,
        repo: selectedRepo.name,
        branch: activeBranch || selectedRepo.defaultBranch,
        lastCommitSha: result.headSha,
        detectedStack: result.detectedStack,
        originalFiles: result.files,
      };
      setProject(imported, true);
      setStatusMsg(
        `Pulled ${Object.keys(result.files).length} files (${result.detectedStack}) from ${selectedRepo.fullName}@${activeBranch}.`
      );
      setOpen(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Failed to pull website files. Ensure this branch contains HTML/CSS or studio.json."
      );
    } finally {
      setSyncBusy(null);
    }
  }

  async function handlePushWebsite() {
    if (!selectedRepo) return;
    setSyncBusy("push");
    setErrorMsg(null);
    setStatusMsg(null);
    setLastCommitUrl(null);
    try {
      const filesToWrite = exportStudioProject(project, {
        animationKeyframesCss: generateAllAnimationKeyframesCss(),
        animationBindingCss: generateBindingCss,
        includeStudioJson: true,
      });
      const res = await pushRepoWebsite(githubToken, {
        owner: selectedRepo.owner,
        repo: selectedRepo.name,
        branch: activeBranch || selectedRepo.defaultBranch,
        commitMessage: commitMessage.trim() || "Update website via WebTouch Studio",
        filesToWrite,
      });
      setLinkedGithub({
        ...(project.linkedGithub ?? {
          owner: selectedRepo.owner,
          repo: selectedRepo.name,
          branch: activeBranch || selectedRepo.defaultBranch,
        }),
        owner: selectedRepo.owner,
        repo: selectedRepo.name,
        branch: activeBranch || selectedRepo.defaultBranch,
        lastCommitSha: res.commitSha,
      });
      setLastCommitUrl(res.commitUrl);
      setStatusMsg(`Pushed ${res.filesWritten} files in 1 commit (${res.commitSha.slice(0, 7)})!`);
      const cmList = await listCommits(githubToken, selectedRepo.owner, selectedRepo.name, activeBranch, 8).catch(() => []);
      setCommits(cmList);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to push commit to GitHub.");
    } finally {
      setSyncBusy(null);
    }
  }

  async function handleEnablePages() {
    if (!selectedRepo) return;
    setSyncBusy("pages");
    setErrorMsg(null);
    try {
      const pg = await enableGitHubPages(
        githubToken,
        selectedRepo.owner,
        selectedRepo.name,
        activeBranch || selectedRepo.defaultBranch,
        "/"
      );
      setPagesStatus(pg);
      setStatusMsg("GitHub Pages enabled! Your site will be live shortly.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not enable GitHub Pages.");
    } finally {
      setSyncBusy(null);
    }
  }

  const filteredRepos = repos.filter((r) => {
    const matchesSearch =
      !search.trim() ||
      r.fullName.toLowerCase().includes(search.toLowerCase()) ||
      (r.description ?? "").toLowerCase().includes(search.toLowerCase());
    const matchesVis = visibility === "all" || r.visibility === visibility;
    return matchesSearch && matchesVis;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-3 sm:p-6">
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-[28px] m3-card shadow-2xl overflow-hidden text-zinc-100">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl m3-tonal">
              <FolderGit2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold">GitHub Studio & Repo Manager</h2>
              <p className="text-[11px] text-zinc-400">
                Sign in with GitHub, pull existing websites, manage repos, and push commits
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {githubUser && (
              <div className="hidden sm:flex items-center gap-2 px-3 py-1 rounded-full m3-elevated">
                <img src={githubUser.avatarUrl} alt={githubUser.login} className="w-5 h-5 rounded-full" />
                <span className="text-xs font-semibold">@{githubUser.login}</span>
                <button
                  type="button"
                  onClick={() => {
                    logoutGitHub();
                    setRepos([]);
                    setSelectedRepo(null);
                    setTokenInput("");
                  }}
                  className="p-1 text-zinc-400 hover:text-rose-400"
                  title="Sign out"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            <button
              type="button"
              aria-label="Close GitHub modal"
              onClick={() => setOpen(false)}
              className="p-2 rounded-full bg-white/5 hover:bg-white/10 text-zinc-300 m3-spring"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {(errorMsg || statusMsg) && (
          <div className="px-5 pt-3 space-y-1.5">
            {errorMsg && (
              <div className="px-4 py-2.5 rounded-2xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-200">
                {errorMsg}
              </div>
            )}
            {statusMsg && (
              <div className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 text-xs text-emerald-200">
                <span>{statusMsg}</span>
                {lastCommitUrl && (
                  <a
                    href={lastCommitUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 underline font-semibold"
                  >
                    View Commit <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            )}
          </div>
        )}

        {/* Body */}
        {!githubUser ? (
          <div className="p-5 sm:p-8 flex-1 overflow-y-auto flex flex-col items-center justify-center">
            <div className="w-full max-w-md p-6 rounded-[26px] m3-elevated space-y-5 shadow-xl">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl m3-tonal flex items-center justify-center shrink-0">
                  <Github className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">Sign in with GitHub</h3>
                  <p className="text-xs text-zinc-400">
                    Full OAuth login — works across Windows PC & Mobile
                  </p>
                </div>
              </div>

              {!deviceFlow ? (
                <>
                  {!serverHasClientId && (
                    <div className="p-3.5 rounded-2xl bg-black/25 border border-white/10 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-zinc-200">
                          One-time GitHub OAuth App Setup
                        </span>
                        <a
                          href="https://github.com/settings/applications/new"
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-semibold underline"
                          style={{ color: "var(--m3-primary)" }}
                        >
                          Create OAuth App <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                      <ol className="text-[11px] text-zinc-400 space-y-1 list-decimal list-inside">
                        <li>Set Homepage URL to <code className="text-zinc-200">{window.location.origin}</code> &amp; Callback URL to <code className="text-zinc-200">{window.location.origin}/api/github/oauth/callback</code></li>
                        <li>Check <strong className="text-zinc-200">"Enable Device Flow"</strong> at the bottom</li>
                        <li>Paste the generated <strong className="text-zinc-200">Client ID</strong> below (or set <code className="text-zinc-200">GITHUB_CLIENT_ID</code> + <code className="text-zinc-200">GITHUB_CLIENT_SECRET</code> in Vercel)</li>
                      </ol>
                      <input
                        type="text"
                        value={clientId}
                        onChange={(e) => setClientId(e.target.value)}
                        placeholder="Ov23liXXXXXXXXXXXXXX"
                        className="w-full px-3.5 py-2 rounded-xl bg-black/40 border border-white/15 focus:border-[var(--m3-primary)] focus:outline-none text-xs font-mono text-white"
                      />
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={authLoading}
                    onClick={startOAuthDeviceLogin}
                    className="w-full py-3 rounded-full m3-primary-btn text-sm flex items-center justify-center gap-2 shadow-lg"
                  >
                    {authLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Github className="w-4 h-4" />
                    )}
                    Continue with GitHub
                  </button>

                  <div className="pt-1 border-t border-white/10">
                    <button
                      type="button"
                      onClick={() => setShowPatFallback((v) => !v)}
                      className="w-full text-center text-[11px] text-zinc-400 hover:text-zinc-200 flex items-center justify-center gap-1"
                    >
                      <KeyRound className="w-3 h-3" />
                      {showPatFallback ? "Hide token login" : "Advanced: Sign in with a token instead"}
                    </button>

                    {showPatFallback && (
                      <div className="mt-3 space-y-2">
                        <input
                          type="password"
                          value={tokenInput}
                          onChange={(e) => setTokenInput(e.target.value)}
                          placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
                          className="w-full px-3 py-2 rounded-xl bg-black/35 border border-white/15 text-xs font-mono"
                        />
                        <button
                          type="button"
                          disabled={authLoading || !tokenInput.trim()}
                          onClick={() => handleSignInWithAccessToken(tokenInput)}
                          className="w-full py-2 rounded-full m3-tonal text-xs font-semibold"
                        >
                          Verify Token
                        </button>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="p-4 rounded-2xl bg-black/30 border border-[var(--m3-primary)]/40 space-y-4 text-center">
                  <div className="text-xs text-zinc-300">
                    Enter this code on GitHub to sign in:
                  </div>
                  <div className="flex items-center justify-center gap-2">
                    <span className="px-5 py-2.5 rounded-2xl bg-black/50 border border-white/15 text-xl font-extrabold font-mono tracking-widest text-white">
                      {deviceFlow.userCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(deviceFlow.userCode);
                        setCopiedCode(true);
                        setTimeout(() => setCopiedCode(false), 1500);
                      }}
                      className="p-2.5 rounded-2xl m3-tonal"
                      title="Copy code"
                    >
                      {copiedCode ? <Check className="w-4 h-4 text-emerald-300" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>

                  <a
                    href={deviceFlow.verificationUri}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full py-2.5 rounded-full m3-primary-btn text-xs inline-flex items-center justify-center gap-2"
                  >
                    Open GitHub Authorization Page <ExternalLink className="w-3.5 h-3.5" />
                  </a>

                  <div className="flex items-center justify-center gap-2 text-[11px] text-zinc-400">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Waiting for you to authorize on GitHub...
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-hidden grid grid-cols-1 md:grid-cols-12">
            {/* Left: Repo List */}
            <div className="md:col-span-5 border-b md:border-b-0 md:border-r border-white/10 flex flex-col overflow-hidden max-h-[300px] md:max-h-none">
              <div className="p-3 border-b border-white/10 space-y-2">
                <div className="flex items-center gap-1.5">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search your repos..."
                      className="w-full pl-8 pr-3 py-1.5 rounded-full bg-black/25 border border-white/10 text-xs focus:border-[var(--m3-primary)] focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => loadRepos()}
                    className="p-2 rounded-full m3-elevated hover:brightness-125 text-zinc-200 m3-spring"
                    title="Refresh repos"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${reposLoading ? "animate-spin" : ""}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCreateRepo((v) => !v)}
                    className="p-2 rounded-full m3-primary-btn"
                    title="Create New Repo"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex gap-1">
                  {(["all", "public", "private"] as const).map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setVisibility(v)}
                      className={`px-3 py-1 rounded-full text-[10px] font-semibold capitalize m3-spring ${
                        visibility === v ? "m3-tonal" : "m3-elevated text-zinc-400"
                      }`}
                    >
                      {v}
                    </button>
                  ))}
                </div>

                {showCreateRepo && (
                  <form
                    onSubmit={handleCreateRepo}
                    className="p-3 rounded-2xl m3-elevated border border-[var(--m3-primary)]/40 space-y-2"
                  >
                    <input
                      type="text"
                      required
                      value={newRepoName}
                      onChange={(e) => setNewRepoName(e.target.value)}
                      placeholder="new-website-repo"
                      className="w-full px-3 py-1.5 rounded-xl bg-black/35 border border-white/10 text-xs"
                    />
                    <input
                      type="text"
                      value={newRepoDesc}
                      onChange={(e) => setNewRepoDesc(e.target.value)}
                      placeholder="Description (optional)"
                      className="w-full px-3 py-1.5 rounded-xl bg-black/35 border border-white/10 text-xs"
                    />
                    <div className="flex items-center justify-between text-xs">
                      <label className="flex items-center gap-1.5 text-zinc-300">
                        <input
                          type="checkbox"
                          checked={newRepoPrivate}
                          onChange={(e) => setNewRepoPrivate(e.target.checked)}
                        />
                        Private repo
                      </label>
                      <button
                        type="submit"
                        className="px-3.5 py-1 rounded-full m3-primary-btn text-xs"
                      >
                        Create
                      </button>
                    </div>
                  </form>
                )}
              </div>

              <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
                {filteredRepos.map((repo) => {
                  const active = selectedRepo?.id === repo.id;
                  return (
                    <div
                      key={repo.id}
                      onClick={() => openRepoDetails(repo)}
                      className={`p-3 rounded-2xl cursor-pointer m3-spring ${
                        active ? "m3-tonal" : "m3-elevated hover:brightness-125"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-white truncate">{repo.fullName}</span>
                        <span className="px-2 py-0.5 rounded-full bg-black/30 text-[10px] text-zinc-300 shrink-0">
                          {repo.visibility}
                        </span>
                      </div>
                      {repo.description && (
                        <p className="text-[11px] text-zinc-400 truncate mt-0.5">{repo.description}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right: Selected Repo */}
            <div className="md:col-span-7 overflow-y-auto p-4 space-y-4">
              {!selectedRepo ? (
                <div className="h-full flex items-center justify-center text-center text-xs text-zinc-400 p-8">
                  Select a repository on the left to pull an existing website into WebTouch, manage branches, enable GitHub Pages, or push your edits.
                </div>
              ) : (
                <>
                  <div className="flex items-start justify-between gap-2 pb-3 border-b border-white/10">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-white">{selectedRepo.fullName}</h3>
                        <a
                          href={selectedRepo.htmlUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-zinc-400 hover:text-white"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                      <p className="text-[11px] text-zinc-400 mt-0.5">
                        Default branch: {selectedRepo.defaultBranch}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteRepo(selectedRepo)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-[11px] font-semibold"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  </div>

                  <div className="p-3.5 rounded-2xl m3-elevated space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[11px] font-semibold text-zinc-300 flex items-center gap-1.5">
                        <GitBranch className="w-3.5 h-3.5" style={{ color: "var(--m3-primary)" }} />
                        Active Branch
                      </label>
                      <select
                        value={activeBranch}
                        onChange={(e) => handleBranchChange(e.target.value)}
                        className="px-3 py-1 rounded-full bg-black/35 border border-white/10 text-xs"
                      >
                        {branches.map((b) => (
                          <option key={b.name} value={b.name} className="bg-zinc-900">
                            {b.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={newBranchName}
                        onChange={(e) => setNewBranchName(e.target.value)}
                        placeholder="Create new branch (e.g. redesign)"
                        className="flex-1 px-3 py-1.5 rounded-full bg-black/35 border border-white/10 text-xs"
                      />
                      <button
                        type="button"
                        onClick={handleCreateBranch}
                        className="px-3.5 py-1.5 rounded-full m3-tonal text-xs font-semibold"
                      >
                        + Branch
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-4 rounded-2xl m3-tonal space-y-2.5">
                      <div className="text-xs font-bold flex items-center gap-1.5">
                        <DownloadCloud className="w-4 h-4" />
                        Pull Existing Site
                      </div>
                      <p className="text-[11px] opacity-85 leading-relaxed">
                        Clones HTML, CSS, JS, or <code>studio.json</code> from <code>{activeBranch}</code> into editable visual tiles.
                      </p>
                      <button
                        type="button"
                        disabled={syncBusy !== null}
                        onClick={handlePullWebsite}
                        className="w-full py-2.5 rounded-full m3-primary-btn text-xs flex items-center justify-center gap-1.5"
                      >
                        {syncBusy === "pull" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <DownloadCloud className="w-3.5 h-3.5" />}
                        Pull & Edit in Studio
                      </button>
                    </div>

                    <div className="p-4 rounded-2xl bg-emerald-500/12 border border-emerald-500/30 space-y-2.5">
                      <div className="text-xs font-bold text-emerald-200 flex items-center gap-1.5">
                        <UploadCloud className="w-4 h-4" />
                        Push Current Studio
                      </div>
                      <input
                        type="text"
                        value={commitMessage}
                        onChange={(e) => setCommitMessage(e.target.value)}
                        placeholder="Commit message"
                        className="w-full px-3 py-1.5 rounded-full bg-black/35 border border-emerald-500/30 text-xs"
                      />
                      <button
                        type="button"
                        disabled={syncBusy !== null}
                        onClick={handlePushWebsite}
                        className="w-full py-2.5 rounded-full bg-emerald-400 hover:bg-emerald-300 text-zinc-950 text-xs font-bold flex items-center justify-center gap-1.5 m3-spring"
                      >
                        {syncBusy === "push" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UploadCloud className="w-3.5 h-3.5" />}
                        Commit & Push
                      </button>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-2xl m3-elevated flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-bold flex items-center gap-1.5">
                        <Globe className="w-3.5 h-3.5 text-cyan-300" />
                        GitHub Pages Hosting
                      </div>
                      {pagesStatus?.enabled && pagesStatus.url ? (
                        <a
                          href={pagesStatus.url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] text-cyan-300 underline truncate block mt-0.5"
                        >
                          {pagesStatus.url}
                        </a>
                      ) : (
                        <p className="text-[11px] text-zinc-400 mt-0.5">
                          Publish this branch as a live website for free.
                        </p>
                      )}
                    </div>
                    {!pagesStatus?.enabled && (
                      <button
                        type="button"
                        disabled={syncBusy !== null}
                        onClick={handleEnablePages}
                        className="px-3.5 py-1.5 rounded-full bg-cyan-400 hover:bg-cyan-300 text-zinc-950 text-xs font-bold shrink-0"
                      >
                        Enable Pages
                      </button>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                      Recent Commits ({activeBranch})
                    </div>
                    <div className="space-y-1.5">
                      {commits.map((c) => (
                        <a
                          key={c.sha}
                          href={c.htmlUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl m3-elevated hover:brightness-125 text-xs m3-spring"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <GitCommitHorizontal className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                            <span className="truncate text-zinc-100">{c.message}</span>
                          </div>
                          <span className="font-mono text-[10px] text-zinc-400 shrink-0">
                            {c.sha.slice(0, 7)}
                          </span>
                        </a>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
