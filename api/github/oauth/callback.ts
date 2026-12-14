import type { IncomingMessage, ServerResponse } from "node:http";

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const rawHost = req.headers["x-forwarded-host"] || req.headers.host || "localhost:5173";
  const host = Array.isArray(rawHost) ? rawHost[0] : rawHost;
  const rawProto = req.headers["x-forwarded-proto"] || (host.startsWith("localhost") ? "http" : "https");
  const proto = Array.isArray(rawProto) ? rawProto[0] : rawProto;
  const baseOrigin = `${proto}://${host}`;

  const reqUrl = new URL(req.url || "/", baseOrigin);
  const code = reqUrl.searchParams.get("code");
  const error = reqUrl.searchParams.get("error");
  const errorDesc = reqUrl.searchParams.get("error_description");

  if (error || !code) {
    const target = `${baseOrigin}/#gh_error=${encodeURIComponent(errorDesc || error || "Missing OAuth code")}`;
    res.statusCode = 302;
    res.setHeader("Location", target);
    res.end();
    return;
  }

  const clientId = process.env.GITHUB_CLIENT_ID || process.env.VITE_GITHUB_CLIENT_ID || "";
  const clientSecret = process.env.GITHUB_CLIENT_SECRET || "";
  if (!clientId || !clientSecret) {
    const target = `${baseOrigin}/#gh_error=${encodeURIComponent("Server missing GITHUB_CLIENT_ID or GITHUB_CLIENT_SECRET")}`;
    res.statusCode = 302;
    res.setHeader("Location", target);
    res.end();
    return;
  }

  try {
    const ghRes = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: `${baseOrigin}/api/github/oauth/callback`,
      }).toString(),
    });
    const data = (await ghRes.json()) as {
      access_token?: string;
      error?: string;
      error_description?: string;
    };
    if (!data.access_token) {
      const target = `${baseOrigin}/#gh_error=${encodeURIComponent(data.error_description || data.error || "Token exchange failed")}`;
      res.statusCode = 302;
      res.setHeader("Location", target);
      res.end();
      return;
    }

    const target = `${baseOrigin}/#gh_token=${encodeURIComponent(data.access_token)}`;
    res.statusCode = 302;
    res.setHeader("Location", target);
    res.end();
  } catch (err) {
    const msg = err instanceof Error ? err.message : "OAuth callback failed";
    res.statusCode = 302;
    res.setHeader("Location", `${baseOrigin}/#gh_error=${encodeURIComponent(msg)}`);
    res.end();
  }
}
