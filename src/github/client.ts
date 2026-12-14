import type { GitHubApiError, GitHubRateLimit, GitHubUser, OAuthExchangeHelper, OAuthExchangeRequest, GitHubOAuthSession } from "./types";

export const GITHUB_API_BASE = "https://api.github.com";
export const GITHUB_ACCEPT = "application/vnd.github+json";
export const GITHUB_API_VERSION = "2022-11-28";

export class GitHubRequestError extends Error implements GitHubApiError {
  readonly name = "GitHubApiError" as const;
  readonly status: number;
  readonly documentationUrl?: string;
  readonly errors?: unknown;
  readonly requestId?: string;
  readonly rateLimit?: GitHubRateLimit;

  constructor(input: Omit<GitHubApiError, "name">) {
    super(input.message);
    this.status = input.status;
    this.documentationUrl = input.documentationUrl;
    this.errors = input.errors;
    this.requestId = input.requestId;
    this.rateLimit = input.rateLimit;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export interface GitHubResponse<T> {
  data: T;
  rateLimit: GitHubRateLimit;
  etag?: string;
  link?: string;
}

export interface GitHubRequestOptions extends Omit<RequestInit, "headers"> {
  headers?: HeadersInit;
  /** Set false for endpoints with non-JSON responses. */
  parseJson?: boolean;
}

export function parseRateLimit(headers: Headers): GitHubRateLimit {
  const numberHeader = (key: string): number | undefined => {
    const value = headers.get(key);
    if (value === null) return undefined;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  };
  const reset = numberHeader("x-ratelimit-reset");
  return {
    limit: numberHeader("x-ratelimit-limit"),
    remaining: numberHeader("x-ratelimit-remaining"),
    used: numberHeader("x-ratelimit-used"),
    resource: headers.get("x-ratelimit-resource") ?? undefined,
    resetAt: reset === undefined ? undefined : new Date(reset * 1000),
  };
}

function apiErrorMessage(status: number, message?: string, remaining?: number): string {
  if (status === 401) return "GitHub rejected the token. Check that it is valid and has the required permissions.";
  if (status === 403 && remaining === 0) return "GitHub API rate limit reached. Try again after the reset time.";
  if (status === 403) return message || "GitHub denied this request. Check token permissions and repository access.";
  if (status === 404) return "GitHub could not find this resource. It may not exist or your token may not have access.";
  if (status === 409) return message || "GitHub could not apply this change because the repository state has changed.";
  if (status === 422) return message || "GitHub could not process the request. Check the supplied values.";
  return message || `GitHub API request failed (${status}).`;
}

export async function githubRequest<T>(token: string, path: string, options: GitHubRequestOptions = {}): Promise<GitHubResponse<T>> {
  if (!token.trim()) throw new GitHubRequestError({ status: 0, message: "A GitHub access token is required." });
  const url = /^https:\/\//i.test(path) ? path : `${GITHUB_API_BASE}${path.startsWith("/") ? "" : "/"}${path}`;
  const headers = new Headers(options.headers);
  headers.set("Accept", GITHUB_ACCEPT);
  headers.set("Authorization", `Bearer ${token}`);
  headers.set("X-GitHub-Api-Version", GITHUB_API_VERSION);
  if (options.body !== undefined && !headers.has("Content-Type")) headers.set("Content-Type", "application/json; charset=utf-8");
  let response: Response;
  try {
    response = await fetch(url, { ...options, headers });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "Network request failed.";
    throw new GitHubRequestError({ status: 0, message: `Could not reach GitHub: ${message}` });
  }
  const rateLimit = parseRateLimit(response.headers);
  const text = response.status === 204 ? "" : await response.text();
  let body: unknown;
  if (text && options.parseJson !== false) {
    try { body = JSON.parse(text); } catch { body = text; }
  } else body = text;
  if (!response.ok) {
    const data = body && typeof body === "object" ? body as Record<string, unknown> : {};
    const rawMessage = typeof data.message === "string" ? data.message : undefined;
    throw new GitHubRequestError({
      status: response.status,
      message: apiErrorMessage(response.status, rawMessage, rateLimit.remaining),
      documentationUrl: typeof data.documentation_url === "string" ? data.documentation_url : undefined,
      errors: data.errors,
      requestId: response.headers.get("x-github-request-id") ?? undefined,
      rateLimit,
    });
  }
  return { data: body as T, rateLimit, etag: response.headers.get("etag") ?? undefined, link: response.headers.get("link") ?? undefined };
}

export async function validateTokenAndGetUser(token: string): Promise<GitHubUser> {
  const { data } = await githubRequest<Record<string, unknown>>(token, "/user");
  return {
    ...data,
    login: String(data.login ?? ""),
    id: Number(data.id),
    name: typeof data.name === "string" ? data.name : null,
    email: typeof data.email === "string" ? data.email : null,
    avatarUrl: String(data.avatar_url ?? ""),
    htmlUrl: String(data.html_url ?? ""),
  } as GitHubUser;
}

/** OAuth code exchange is delegated to the app's trusted backend. */
export function exchangeOAuthCode(helper: OAuthExchangeHelper, request: OAuthExchangeRequest): Promise<GitHubOAuthSession> {
  return helper.exchange(request);
}
