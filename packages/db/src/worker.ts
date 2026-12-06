// Placeholder worker entry so the @rundex/db wrangler.toml has a valid
// `main` for local D1 tooling and the vitest workers pool.
export default {
  fetch(): Response {
    return new Response("@rundex/db — see apps/worker for the rundex API\n", {
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  },
};
