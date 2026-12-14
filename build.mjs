import { build } from "esbuild";
for (const [entry, outfile] of [
  ["app.tsx", "dist/app.js"],
  ["worker.ts", "extension/worker.js"],
])
  await build({
    entryPoints: [entry],
    outfile,
    bundle: true,
    minify: true,
    define: { "process.env.NODE_ENV": '"production"' },
  });
