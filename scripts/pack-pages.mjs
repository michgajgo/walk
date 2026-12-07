import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
const dir = resolve("dist");
const file = resolve(dir, "index.html");
let html = readFileSync(file,"utf8");
let jsCount = 0, cssCount = 0;
function asset(url) {
  const relative = url.replace(/^\/walk\//, "").replace(/^\.\//, "").replace(/^\//, "");
  if (!relative.startsWith("assets/")) throw new Error("Unexpected asset: " + url);
  const file = resolve(dir, relative);
  if (!existsSync(file)) throw new Error("Missing asset: " + file);
  return readFileSync(file,"utf8");
}
html = html.replace(/<script\b[^>]*\bsrc="([^"]+)"[^>]*><\/script>/g, (tag,url) => {
  jsCount++;
  return '<script type="module">\n' + asset(url).replace(/<\/script/gi, "<\\/script") + '\n</script>';
});
html = html.replace(/<link\b[^>]*\brel="stylesheet"[^>]*\bhref="([^"]+)"[^>]*>/g, (tag,url) => {
  if (/^https?:/.test(url)) return "";
  cssCount++;
  return "<style>\n" + asset(url).replace(/<\/style/gi,"<\\/style") + "\n</style>";
});
html = html.replace(/<link\b[^>]*\brel="(?:modulepreload|preconnect)"[^>]*>/g,"");
if (jsCount !== 1 || cssCount < 1) throw new Error("Expected one script and CSS, got " + jsCount + "/" + cssCount);
writeFileSync(file,html);
writeFileSync(resolve(dir,"404.html"),html);
console.log("Self-contained Pages HTML:", Buffer.byteLength(html), "bytes");
