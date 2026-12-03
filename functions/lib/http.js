export function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });
}

export function errorResponse(message, status = 400, details = undefined) {
  const payload = { error: message };
  if (details !== undefined) payload.details = details;
  return jsonResponse(payload, status);
}

export async function parseJsonBody(request) {
  try {
    return await request.json();
  } catch {
    throw new HttpError("Cuerpo JSON inválido.", 400);
  }
}

export class HttpError extends Error {
  constructor(message, status = 500, details = undefined) {
    super(message);
    this.status = status;
    this.details = details;
  }
}
