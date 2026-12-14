import { readBody, sendJson, type ServerlessReq, type ServerlessRes } from "../../../_shared";

export default async function handler(req: ServerlessReq, res: ServerlessRes) {
  if (req.method !== "POST") {
    sendJson(res, 405, { error: "Method not allowed" });
    return;
  }
  try {
    const body = await readBody(req);
    const clientId =
      (typeof body.clientId === "string" && body.clientId.trim()) ||
      process.env.GITHUB_CLIENT_ID ||
      process.env.VITE_GITHUB_CLIENT_ID ||
      "";
    if (!clientId) {
      sendJson(res, 400, { error: "Missing GitHub OAuth Client ID." });
      return;
    }
    const scope = typeof body.scope === "string" ? body.scope : "repo read:user";
    const ghRes = await fetch("https://github.com/login/device/code", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ client_id: clientId, scope }).toString(),
    });
    const text = await ghRes.text();
    res.statusCode = ghRes.status;
    res.setHeader("Content-Type", "application/json");
    res.end(text);
  } catch (err) {
    sendJson(res, 500, {
      error: err instanceof Error ? err.message : "OAuth device code error",
    });
  }
}
