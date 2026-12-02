import { readFile, readdir, writeFile } from "node:fs/promises";

// Produce one portable file from the same entry point used during development.
const root = new URL("../", import.meta.url);
const readText = name => readFile(new URL(name, root), "utf8");
const html = await readText("index.html");
const css = await readText("styles.css");
const art = {};
for (const name of (await readdir(new URL("assets/", root))).filter(n => n.endsWith(".webp")).sort()) {
  const bytes = await readFile(new URL("assets/" + name, root));
  art[name.slice(0, -5)] = "data:image/webp;base64," + bytes.toString("base64");
}
const scriptTags = /<script defer src="([a-z0-9-]+\.js)"><\/script>/g;
const sources = await Promise.all([...html.matchAll(scriptTags)].map(match => readText(match[1])));
const cover = 'url("assets/cover.webp")';
if (!art.cover || !sources.length || !css.includes(cover)) throw new Error("Missing entry point or cover artwork");
const bootstrap = [
  "globalThis.ArchiveEmbeddedArt = " + JSON.stringify(art) + ";",
  'document.documentElement.style.setProperty("--offline-cover", \'url("\' + ArchiveEmbeddedArt.cover + \'")\');'
].join("\n");
const result = html
  .replace('<link rel="stylesheet" href="styles.css">', () => "<script>" + bootstrap + "</script>\n<style>\n" + css.replace(cover, "var(--offline-cover)") + "\n</style>")
  .replace(scriptTags, "")
  .replace("</body>", () => "<script>\n" + sources.join("\n").replace(/<\/script/gi, "<\\/script") + "\n</script>\n</body>");
await writeFile(new URL("断链.html", root), result, "utf8");
console.log("断链.html · " + Object.keys(art).length + " embedded images · " + (Buffer.byteLength(result) / 1048576).toFixed(2) + " MiB");
