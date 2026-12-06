import { createRemoteJWKSet, jwtVerify } from "jose";
import { errorResponse } from "./lib/http.js";
import { resolveCommitAuthor } from "./lib/github.js";

const jwksCache = new Map();

function getJwks(teamDomain) {
  const normalized = teamDomain
    .replace(/^https?:\/\//i, "")
    .replace(/\/+$/, "");
  if (!jwksCache.has(normalized)) {
    const url = new URL(`https://${normalized}/cdn-cgi/access/certs`);
    jwksCache.set(normalized, createRemoteJWKSet(url));
  }
  return { jwks: jwksCache.get(normalized), issuer: `https://${normalized}` };
}

export async function onRequest(context) {
  const url = new URL(context.request.url);
  if (!url.pathname.startsWith("/api/")) {
    return context.next();
  }

  const { env } = context;
  const jwt = context.request.headers.get("Cf-Access-Jwt-Assertion");

  let email = "";
  let isDevBypass = false;

  if (env.CF_ACCESS_TEAM_DOMAIN && env.CF_ACCESS_AUD) {
    if (!jwt) {
      return errorResponse(
        "Falta token de autenticación de Cloudflare Access.",
        401,
      );
    }
    try {
      const { jwks, issuer } = getJwks(env.CF_ACCESS_TEAM_DOMAIN);
      const { payload } = await jwtVerify(jwt, jwks, {
        issuer,
        audience: env.CF_ACCESS_AUD,
      });
      email = String(payload.email || "")
        .trim()
        .toLowerCase();
      if (!email) {
        return errorResponse(
          "El token de Cloudflare Access no contiene email.",
          401,
        );
      }
    } catch (err) {
      return errorResponse(
        "Token de Cloudflare Access inválido o expirado.",
        401,
        err.message,
      );
    }
  } else if (env.DEV_USER_EMAIL) {
    email = String(env.DEV_USER_EMAIL).trim().toLowerCase();
    isDevBypass = true;
  } else {
    return errorResponse(
      "Autenticación no configurada (define CF_ACCESS_TEAM_DOMAIN y CF_ACCESS_AUD, o DEV_USER_EMAIL en local).",
      500,
    );
  }

  if (env.ALLOWED_EMAILS) {
    const allowed = String(env.ALLOWED_EMAILS)
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (allowed.length > 0 && !allowed.includes(email)) {
      return errorResponse(
        "Usuario no autorizado para operar este panel.",
        403,
      );
    }
  }

  const author = resolveCommitAuthor(env, email);
  context.data.user = {
    email: author.email,
    name: author.name,
    isDevBypass,
  };

  try {
    return await context.next();
  } catch (err) {
    const status = Number.isInteger(err?.status) ? err.status : 500;
    return errorResponse(
      err?.message || "Error interno del servidor.",
      status,
      err?.details,
    );
  }
}
