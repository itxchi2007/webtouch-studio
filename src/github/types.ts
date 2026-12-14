/** Shared types for the browser-only GitHub integration. */
export interface GitHubAuthConfig {
  /** Personal access token. Keep this value out of URLs and logs. */
  token?: string;
  /** OAuth session supplied by the host application's OAuth flow. */
  oauthSession?: GitHubOAuthSession;
}

export interface GitHubOAuthSession {
  accessToken: string;
  tokenType?: string;
  scope?: string;
  expiresAt?: string;
  refreshToken?: string;
}

export interface OAuthExchangeRequest {
  code: string;
  redirectUri?: string;
  state?: string;
}

/** Host adapter: browser apps must exchange OAuth codes through a trusted backend. */
export interface OAuthExchangeHelper {
  exchange(request: OAuthExchangeRequest): Promise<GitHubOAuthSession>;
}

export interface GitHubUser {
  login: string;
  id: number;
  name: string | null;
  email: string | null;
  avatarUrl: string;
  htmlUrl: string;
  [key: string]: unknown;
}

export interface GitHubRepo {
  id: number;
  name: string;
  fullName: string;
  owner: string;
  description: string | null;
  isPrivate: boolean;
  htmlUrl: string;
  cloneUrl: string;
  defaultBranch: string;
  updatedAt: string;
  createdAt: string;
  pushedAt: string | null;
  visibility: "public" | "private" | "internal";
  hasPages: boolean;
  [key: string]: unknown;
}

export interface GitHubBranch {
  name: string;
  commitSha: string;
  protected: boolean;
  [key: string]: unknown;
}

export interface GitHubCommit {
  sha: string;
  message: string;
  htmlUrl: string;
  authorName: string | null;
  authorEmail: string | null;
  date: string | null;
  [key: string]: unknown;
}

export type RepoFileMap = Record<string, string>;

export type DetectedStack =
  | "webtouch"
  | "nextjs"
  | "react-vite"
  | "tailwind-html"
  | "static-html"
  | "unknown";

export interface SyncPullResult {
  files: RepoFileMap;
  assets?: Record<string, string>;
  headSha: string;
  hasStudioJson: boolean;
  detectedStack: DetectedStack;
}

export interface SyncPushOptions {
  owner: string;
  repo: string;
  branch: string;
  commitMessage: string;
  filesToWrite: RepoFileMap;
  filesToDelete?: string[];
}

export interface SyncPushResult {
  commitSha: string;
  commitUrl: string;
  treeSha: string;
  filesWritten: number;
  filesDeleted: number;
}

export interface GitHubPagesStatus {
  enabled: boolean;
  url?: string;
  status?: string;
  branch?: string;
  path?: "/" | "/docs";
  [key: string]: unknown;
}

export interface GitHubRateLimit {
  limit?: number;
  remaining?: number;
  resetAt?: Date;
  used?: number;
  resource?: string;
}

export interface GitHubApiError {
  name: "GitHubApiError";
  message: string;
  status: number;
  documentationUrl?: string;
  errors?: unknown;
  requestId?: string;
  rateLimit?: GitHubRateLimit;
}
