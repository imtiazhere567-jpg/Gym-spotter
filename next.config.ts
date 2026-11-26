import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PGlite (local embedded Postgres) ships WASM files and must not be bundled.
  serverExternalPackages: ["@electric-sql/pglite"],
  // Migrations are read at runtime from src/db/migrations.
  outputFileTracingIncludes: { "/**": ["./src/db/migrations/**/*"] },
};

export default nextConfig;
