import { jsonResponse } from "../lib/http.js";

export async function onRequestGet(context) {
  const { env, data } = context;
  return jsonResponse({
    user: data.user,
    coversBaseURL: (
      env.COVERS_BASE_URL || "https://img.saosoragrimoire.com"
    ).replace(/\/+$/, ""),
    contentRepo: `${env.GITHUB_CONTENT_OWNER || "saosora-grimoire"}/${env.GITHUB_CONTENT_REPO || "saosora-grimoire"}`,
  });
}
