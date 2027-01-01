import { cp, mkdir, rm } from "node:fs/promises";
await rm("dist", { recursive: true, force: true });
await mkdir("dist", { recursive: true });
for (const f of ["index.html", "styles.css", "logic.js", "app.js"]) {
  await cp(f, `dist/${f}`);
}
console.log("Built dist/: index.html styles.css logic.js app.js");
