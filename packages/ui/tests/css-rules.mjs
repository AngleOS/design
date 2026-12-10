// The style rules of a stylesheet, for tests that check where a rule applies (native-feel, page-transition).
import { transform } from "lightningcss";

/** A selector list's selectors: its commas outside parentheses. */
export function selectors(list) {
  const parts = [""];
  let depth = 0;
  for (const c of list) {
    depth += c === "(" ? 1 : c === ")" ? -1 : 0;
    if (c === "," && depth === 0) parts.push("");
    else parts[parts.length - 1] += c;
  }
  return parts.map((p) => p.trim());
}

/** Every style rule as { selector, at (its @-rule wrappers), declarations: [[property, value]] }, nesting flattened. */
export function rules(css) {
  // Safari 15 has no CSS nesting, so Lightning CSS writes each nested rule out in full.
  const flat = transform({ filename: "styles.css", code: Buffer.from(css), targets: { safari: 15 << 16 } }).code.toString();
  const found = [];
  const walk = (text, at) => {
    let i = 0;
    while (i < text.length) {
      const open = text.indexOf("{", i);
      if (open < 0) break;
      const prelude = text.slice(i, open).replace(/\/\*[\s\S]*?\*\//g, "").trim().split(";").at(-1).trim();
      let depth = 1;
      let close = open + 1;
      for (; depth > 0; close++) depth += text[close] === "{" ? 1 : text[close] === "}" ? -1 : 0;
      const body = text.slice(open + 1, close - 1);
      if (prelude.startsWith("@")) walk(body, [...at, prelude]);
      else {
        const declarations = body
          .split(";")
          .map((d) => d.trim())
          .filter(Boolean)
          .map((d) => [d.slice(0, d.indexOf(":")).trim(), d.slice(d.indexOf(":") + 1).replace("!important", "").trim()]);
        found.push({ selector: prelude, at, declarations });
      }
      i = close;
    }
  };
  walk(flat, []);
  return found;
}
