import { githubRequest, GitHubRequestError } from "./client";
import type { GitHubBranch, GitHubCommit, GitHubPagesStatus, GitHubRepo } from "./types";

export interface ListReposOptions {
  search?: string;
  visibility?: "all" | "public" | "private" | "internal";
  sort?: "updated" | "created" | "pushed" | "full_name";
  direction?: "asc" | "desc";
  perPage?: number;
  /** Optional request signal for cancellation. */
  signal?: AbortSignal;
}

interface RawRepo extends Record<string, unknown> {
  id: number; name: string; full_name: string; private: boolean; default_branch: string;
  html_url: string; clone_url: string; updated_at: string; created_at: string;
  owner: { login: string }; visibility?: string; has_pages?: boolean;
}

function mapRepo(raw: RawRepo): GitHubRepo {
  const visibility = raw.visibility === "internal" ? "internal" : raw.private ? "private" : "public";
  return {
    ...raw,
    id: raw.id,
    name: raw.name,
    fullName: raw.full_name,
    owner: raw.owner.login,
    description: typeof raw.description === "string" ? raw.description : null,
    isPrivate: Boolean(raw.private),
    htmlUrl: raw.html_url,
    cloneUrl: raw.clone_url,
    defaultBranch: raw.default_branch,
    updatedAt: raw.updated_at,
    createdAt: raw.created_at,
    pushedAt: typeof raw.pushed_at === "string" ? raw.pushed_at : null,
    visibility,
    hasPages: Boolean(raw.has_pages),
  };
}

function nextLink(link: string | null): string | undefined {
  if (!link) return;
  for (const part of link.split(",")) {
    const match = part.match(/<([^>]+)>\s*;\s*rel="next"/);
    if (match) return match[1];
  }
}

export async function listUserRepos(token: string, options: ListReposOptions = {}): Promise<GitHubRepo[]> {
  const perPage = Math.max(1, Math.min(100, options.perPage ?? 100));
  const repos: GitHubRepo[] = [];
  let url: string | undefined = `/user/repos?affiliation=owner,collaborator,organization_member&sort=${encodeURIComponent(options.sort ?? "updated")}&direction=${encodeURIComponent(options.direction ?? "desc")}&per_page=${perPage}&page=1`;
  while (url) {
    const result = await githubRequest<RawRepo[]>(token, url, { signal: options.signal });
    repos.push(...result.data.map(mapRepo));
    url = nextLink(result.link ?? null);
  }
  const query = options.search?.trim().toLocaleLowerCase();
  return repos
    .filter((repo) => !query || `${repo.name} ${repo.fullName} ${repo.description ?? ""}`.toLocaleLowerCase().includes(query))
    .filter((repo) => !options.visibility || options.visibility === "all" || repo.visibility === options.visibility)
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
}

export interface CreateRepoOptions { name: string; description?: string; isPrivate?: boolean; autoInit?: boolean }

export async function createRepo(token: string, options: CreateRepoOptions): Promise<GitHubRepo> {
  const { data } = await githubRequest<RawRepo>(token, "/user/repos", {
    method: "POST",
    body: JSON.stringify({ name: options.name, description: options.description ?? "", private: options.isPrivate ?? false, auto_init: options.autoInit ?? true }),
  });
  return mapRepo(data);
}

export async function deleteRepo(token: string, owner: string, repo: string): Promise<void> {
  await githubRequest<unknown>(token, `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`, { method: "DELETE" });
}

export async function listBranches(token: string, owner: string, repo: string, signal?: AbortSignal): Promise<GitHubBranch[]> {
  const result: GitHubBranch[] = [];
  let url: string | undefined = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/branches?per_page=100`;
  while (url) {
    const response = await githubRequest<Array<Record<string, unknown>>>(token, url, { signal });
    result.push(...response.data.map((branch) => ({ ...branch, name: String(branch.name), commitSha: String((branch.commit as Record<string, unknown>)?.sha ?? ""), protected: Boolean(branch.protected) } as GitHubBranch)));
    url = nextLink(response.link ?? null);
  }
  return result;
}

export async function createBranch(token: string, owner: string, repo: string, newBranch: string, fromSha: string): Promise<GitHubBranch> {
  const { data } = await githubRequest<Record<string, unknown>>(token, `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/refs`, {
    method: "POST", body: JSON.stringify({ ref: `refs/heads/${newBranch}`, sha: fromSha }),
  });
  return { name: String(data.ref).replace(/^refs\/heads\//, ""), commitSha: String((data.object as Record<string, unknown>)?.sha ?? ""), protected: false, ...data } as GitHubBranch;
}

export async function listCommits(token: string, owner: string, repo: string, branch: string, limit = 30): Promise<GitHubCommit[]> {
  const perPage = Math.max(1, Math.min(100, limit));
  const { data } = await githubRequest<Array<Record<string, unknown>>>(token, `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits?sha=${encodeURIComponent(branch)}&per_page=${perPage}`);
  return data.map((commit) => {
    const c = commit.commit as Record<string, unknown>;
    const author = c.author as Record<string, unknown> | null;
    return { sha: String(commit.sha), message: String(c.message ?? ""), htmlUrl: String(commit.html_url ?? ""), authorName: typeof author?.name === "string" ? author.name : null, authorEmail: typeof author?.email === "string" ? author.email : null, date: typeof author?.date === "string" ? author.date : null, ...commit } as GitHubCommit;
  });
}

export async function getPagesStatus(token: string, owner: string, repo: string): Promise<GitHubPagesStatus> {
  try {
    const { data } = await githubRequest<Record<string, unknown>>(token, `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pages`);
    const source = data.source as Record<string, unknown> | undefined;
    return { ...data, enabled: true, url: typeof data.html_url === "string" ? data.html_url : undefined, status: typeof data.status === "string" ? data.status : undefined, branch: typeof source?.branch === "string" ? source.branch : undefined, path: source?.path === "/docs" ? "/docs" : "/" };
  } catch (error) {
    if (error instanceof GitHubRequestError && error.status === 404) return { enabled: false };
    throw error;
  }
}

export async function enableGitHubPages(token: string, owner: string, repo: string, branch: string, path: "/" | "/docs" = "/"): Promise<GitHubPagesStatus> {
  const { data } = await githubRequest<Record<string, unknown>>(token, `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pages`, {
    method: "POST", body: JSON.stringify({ source: { branch, path } }),
  });
  return { ...data, enabled: true, url: typeof data.html_url === "string" ? data.html_url : undefined, status: typeof data.status === "string" ? data.status : undefined, branch, path };
}
