import { build } from "esbuild";
const result = await build({
  stdin: {
    contents:
      'export * from "./app/metered"; export * from "./app/network"; export * from "./app/state"; export * from "./app/storage"; export * from "./app/board";',
    resolveDir: process.cwd(),
  },
  plugins: [
    {
      name: "isolate-release-settings",
      setup(build) {
        build.onLoad({ filter: /[/]metered[.]json$/ }, () => ({
          contents: '{"publishableKey":""}',
          loader: "json",
        }));
      },
    },
  ],
  bundle: true,
  write: false,
  format: "esm",
});
export const relay = await import(
  "data:text/javascript;base64," +
    Buffer.from(result.outputFiles[0].contents).toString("base64")
);
export const person = (i) => ({
  id: "u" + i,
  name: "User " + i,
  view: { x: 0, y: 0, scale: 1 },
  cursor: { x: 10, y: i },
  laser: false,
  color: "#635acb",
  preview: null,
});
