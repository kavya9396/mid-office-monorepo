const fs = require("fs");
const path = require("path");

const root = process.argv[2];
const sheets = process.argv.slice(3);

const ss = fs.readFileSync(path.join(root, "xl/sharedStrings.xml"), "utf8");
const strings = [];
const re = /<si>([\s\S]*?)<\/si>/g;
let match;
while ((match = re.exec(ss))) {
  const text = [...match[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((item) => item[1]).join("");
  strings.push(
    text
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&#10;/g, "\n")
      .replace(/&quot;/g, '"'),
  );
}

function dump(sheet) {
  const xml = fs.readFileSync(path.join(root, "xl/worksheets", sheet), "utf8");
  const rows = [...xml.matchAll(/<row[^>]*r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)];
  console.log(`\n==== ${sheet} rows ${rows.length} ====`);
  for (const row of rows) {
    const cells = [...row[2].matchAll(/<c[^>]* r="([A-Z]+)\d+"([^>]*)>([\s\S]*?)<\/c>/g)];
    const values = cells.map((cell) => {
      const ref = cell[1];
      const attrs = cell[2];
      const body = cell[3];
      const value = (body.match(/<v>([\s\S]*?)<\/v>/) || [])[1] ?? "";
      if (attrs.includes('t="s"')) return `${ref}:${strings[Number(value)] ?? ""}`;
      const inline = [...body.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((item) => item[1]).join("");
      if (inline) return `${ref}:${inline}`;
      return `${ref}:${value}`;
    });
    if (values.length > 0) console.log(`${row[1]} | ${values.join(" || ")}`);
  }
}

for (const sheet of sheets) dump(sheet);
