import { HttpError } from "./http.js";

const GITHUB_API = "https://api.github.com";
const GITHUB_PASSTHROUGH_STATUSES = new Set([400, 404, 409, 422, 429]);

export function getGitHubConfig(env) {
  if (!env.GITHUB_TOKEN) {
    throw new HttpError(
      "Falta la variable secreta GITHUB_TOKEN en Cloudflare Pages.",
      500,
    );
  }
  return {
    token: env.GITHUB_TOKEN,
    contentOwner: env.GITHUB_CONTENT_OWNER || "saosora-grimoire",
    contentRepo: env.GITHUB_CONTENT_REPO || "saosora-grimoire",
    contentBranch: env.GITHUB_CONTENT_BRANCH || "main",
    adminOwner: env.GITHUB_ADMIN_OWNER || "saosora-grimoire",
    adminRepo: env.GITHUB_ADMIN_REPO || "saosora-admin",
    adminBranch: env.GITHUB_ADMIN_BRANCH || "main",
  };
}

export function resolveCommitAuthor(env, email) {
  const cleanEmail = String(email || "")
    .trim()
    .toLowerCase();
  let map = {};
  if (env.GITHUB_AUTHORS_MAP) {
    try {
      const parsed = JSON.parse(env.GITHUB_AUTHORS_MAP);
      if (parsed && typeof parsed === "object") {
        for (const [k, v] of Object.entries(parsed)) {
          map[k.trim().toLowerCase()] = String(v).trim();
        }
      }
    } catch {
      // Ignorar JSON malformado y usar fallback
    }
  }
  const fallbackName = cleanEmail.split("@")[0] || "Saosora Admin";
  return {
    name: map[cleanEmail] || fallbackName,
    email: cleanEmail,
  };
}

function encodeUtf8Base64(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function decodeUtf8Base64(base64) {
  const clean = String(base64 || "").replace(/\s+/g, "");
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder("utf-8").decode(bytes);
}

export async function githubFetch(path, token, options = {}) {
  const res = await fetch(`${GITHUB_API}${path}`, {
    ...options,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "User-Agent": "saosora-admin",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {}),
    },
  });

  if (res.status === 204) return null;

  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }

  if (!res.ok) {
    const status = GITHUB_PASSTHROUGH_STATUSES.has(res.status)
      ? res.status
      : 500;
    throw new HttpError(
      data?.message || `Error de GitHub API (${res.status})`,
      status,
      data,
    );
  }
  return data;
}

export async function getRepoFile(cfg, filePath) {
  const encodedPath = filePath.split("/").map(encodeURIComponent).join("/");
  const data = await githubFetch(
    `/repos/${cfg.contentOwner}/${cfg.contentRepo}/contents/${encodedPath}?ref=${encodeURIComponent(cfg.contentBranch)}`,
    cfg.token,
  );
  return {
    path: data.path,
    sha: data.sha,
    content: decodeUtf8Base64(data.content),
  };
}

export async function putRepoFile(
  cfg,
  filePath,
  content,
  message,
  author,
  sha = undefined,
) {
  const encodedPath = filePath.split("/").map(encodeURIComponent).join("/");
  const body = {
    message,
    content: encodeUtf8Base64(content),
    branch: cfg.contentBranch,
    author: { name: author.name, email: author.email },
    committer: { name: author.name, email: author.email },
  };
  if (sha) body.sha = sha;

  return githubFetch(
    `/repos/${cfg.contentOwner}/${cfg.contentRepo}/contents/${encodedPath}`,
    cfg.token,
    {
      method: "PUT",
      body: JSON.stringify(body),
    },
  );
}

export async function fetchAllNovelsViaGraphQL(cfg) {
  const query = `
    query ($owner: String!, $repo: String!, $expr: String!) {
      repository(owner: $owner, name: $repo) {
        object(expression: $expr) {
          ... on Tree {
            entries {
              name
              type
              object {
                ... on Blob {
                  text
                }
              }
            }
          }
        }
      }
    }
  `;

  const result = await githubFetch("/graphql", cfg.token, {
    method: "POST",
    body: JSON.stringify({
      query,
      variables: {
        owner: cfg.contentOwner,
        repo: cfg.contentRepo,
        expr: `${cfg.contentBranch}:content/novelas`,
      },
    }),
  });

  if (result?.errors?.length) {
    throw new HttpError(
      "Error consultando novelas en GitHub GraphQL.",
      500,
      result.errors,
    );
  }

  const entries = result?.data?.repository?.object?.entries || [];
  return entries
    .filter(
      (entry) =>
        entry.type === "blob" &&
        entry.name.endsWith(".md") &&
        entry.name !== "_index.md",
    )
    .map((entry) => ({
      filename: entry.name,
      slug: entry.name.replace(/\.md$/i, ""),
      text: entry.object?.text || "",
    }));
}

export async function dispatchCoverWorkflow(cfg, inputs) {
  await githubFetch(
    `/repos/${cfg.adminOwner}/${cfg.adminRepo}/actions/workflows/process-cover.yml/dispatches`,
    cfg.token,
    {
      method: "POST",
      body: JSON.stringify({
        ref: cfg.adminBranch,
        inputs,
      }),
    },
  );
}
