declare module "*.sql" {
  const content: string;
  export default content;
}

declare module "cloudflare:test" {
  interface ProvidedEnv {
    DB: D1Database;
    ASSETS: Fetcher;
  }
}

declare const __RUNDEX_MIGRATIONS__: { name: string; sql: string }[];
