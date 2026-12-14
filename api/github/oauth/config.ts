import { sendJson, type ServerlessReq, type ServerlessRes } from "../../_shared";

export default function handler(req: ServerlessReq, res: ServerlessRes) {
  if (req.method !== "GET") {
    sendJson(res, 405, { error: "Method not allowed" });
    return;
  }
  const clientId = process.env.GITHUB_CLIENT_ID || process.env.VITE_GITHUB_CLIENT_ID || "";
  const hasClientSecret = Boolean(process.env.GITHUB_CLIENT_SECRET);
  sendJson(res, 200, {
    clientId,
    hasClientSecret,
    oauthRedirectReady: Boolean(clientId && hasClientSecret),
  });
}
