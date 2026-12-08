import fs from "node:fs";

const css = fs.readFileSync("node_modules/katex/dist/katex.min.css", "utf8");
const slim = css
  .replace(/,url\(fonts\/[^)]+\.woff\) format\("woff"\)/g, "")
  .replace(/,url\(fonts\/[^)]+\.ttf\) format\("truetype"\)/g, "")
  .replace(/url\(fonts\//g, "url(../node_modules/katex/dist/fonts/");
fs.writeFileSync("app/katex.css", slim);
console.log("app/katex.css geschrieben,", slim.length, "Zeichen");
