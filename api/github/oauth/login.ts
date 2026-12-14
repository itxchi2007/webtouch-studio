import type { ServerlessReq, ServerlessRes } from "../../_shared";

export default function handler(req: ServerlessReq, res: ServerlessRes) {
  const clientId = process.env.GITHUB_CLIENT_ID || process.env.VITE_GITHUB_CLIENT_ID || "";
  if (!clientId) {
    res.statusCode = 400;
    res.setHeader("Content-Type", "text/plain");
    res.end("GITHUB_CLIENT_ID is not configured in environment variables.");
    return;
  }

  const host = req.headers["x-forwarded-host"] || req.headers.host || "localhost:5173";
  const proto = req.headers["x-forwarded-proto"] || (String(host).startsWith("localhost") ? "http" : "https");
  const redirectUri = `${proto}://${host}/api/github/oauth/callback`;
  const state = Math.random().toString(36).slice(2) + Date.now().toString(36);

  const authUrl = new URL("https://github.com/login/oauth/authorize");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("scope", "repo read:user");
  authUrl.searchParams.set("state", state);

  res.statusCode = 302;
  res.setHeader("Location", authUrl.toString());
  res.end();
}
