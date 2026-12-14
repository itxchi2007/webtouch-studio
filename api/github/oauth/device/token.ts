import type { IncomingMessage, ServerResponse } from "node:http";

async function readBody(req: IncomingMessage & { body?: unknown }): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === "object") return req.body as Record<string, unknown>;
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (c) => {
      raw += String(c);
    });
    req.on("end", () => {
      try {
        resolve(raw ? (JSON.parse(raw) as Record<string, unknown>) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
}

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  if (req.method !== "POST") {
    res.statusCode = 405;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ error: "Method not allowed" }));
    return;
  }
  try {
    const body = await readBody(req);
    const clientId =
      (typeof body.clientId === "string" && body.clientId.trim()) ||
      process.env.GITHUB_CLIENT_ID ||
      process.env.VITE_GITHUB_CLIENT_ID ||
      "";
    const deviceCode = typeof body.deviceCode === "string" ? body.deviceCode : "";
    if (!clientId || !deviceCode) {
      res.statusCode = 400;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ error: "Missing clientId or deviceCode." }));
      return;
    }
    const ghRes = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        client_id: clientId,
        device_code: deviceCode,
        grant_type: "urn:ietf:params:oauth:grant-type:device_code",
      }).toString(),
    });
    const text = await ghRes.text();
    res.statusCode = ghRes.status;
    res.setHeader("Content-Type", "application/json");
    res.end(text);
  } catch (err) {
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ error: err instanceof Error ? err.message : "OAuth token poll error" }));
  }
}
