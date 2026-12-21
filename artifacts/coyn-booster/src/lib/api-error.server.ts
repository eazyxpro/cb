// Shared error translator for route handlers.
//
// Every admin/API handler used to swallow failures as `new Response("err",
// { status: 500 })`, which is why the panels showed a bare "err" with no way
// to tell whether it was a missing env var, a bad token, or a Postgres error.
// Handlers now pass the caught value through here so the browser receives the
// real reason, while Response throws (401/403) keep their original status.

export function toErrorResponse(error: unknown, context: string): Response {
  if (error instanceof Response) return error;

  const message =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "Unknown server error";

  console.error(`[${context}]`, error);

  // Missing backend configuration is the single most common cause of a 500
  // here, and it is not something a retry will fix — say so plainly.
  if (message.includes("Missing Supabase environment variable")) {
    return new Response(
      `${context}: the backend is not configured on this deployment. ${message}`,
      { status: 500 },
    );
  }

  return new Response(`${context}: ${message}`, { status: 500 });
}
