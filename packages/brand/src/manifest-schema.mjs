// Brand manifest v1 JSON Schema (Draft 2020-12) and its ahead-of-time validator compiler.
//
// src/build.mjs writes:
//   - dist/schemas/brand-manifest-v1.json   (shipped in the package and published to cdn.anglehq.net/schemas/)
//   - dist/manifest/validator.js            (plain ESM code, zero runtime dependencies, imported by lib/manifest.js)
//
// Never edit either generated file by hand: change this file and run `npm run build`.

export const BRAND_MANIFEST_SCHEMA_ID = "https://cdn.anglehq.net/schemas/brand-manifest-v1.json";

// Relative file path: segments start with an alphanumeric character (no leading `/`, no `.` or `..`, no dotfiles,
// no empty `//` segments, no trailing `/`).
const REL_FILE = "^[A-Za-z0-9][A-Za-z0-9._-]*(?:/[A-Za-z0-9][A-Za-z0-9._-]*)*$";
const REL_CSS = "^[A-Za-z0-9][A-Za-z0-9._-]*(?:/[A-Za-z0-9][A-Za-z0-9._-]*)*\\.css$";
const REL_SVG = "^[A-Za-z0-9][A-Za-z0-9._-]*(?:/[A-Za-z0-9][A-Za-z0-9._-]*)*\\.svg$";
const REL_RASTER = "^[A-Za-z0-9][A-Za-z0-9._-]*(?:/[A-Za-z0-9][A-Za-z0-9._-]*)*\\.(?:png|jpe?g)$";
const REL_FONT = "^[A-Za-z0-9][A-Za-z0-9._-]*(?:/[A-Za-z0-9][A-Za-z0-9._-]*)*\\.(?:woff2|woff|ttf|otf)$";
const REL_PUBLISH = "^[A-Za-z0-9][A-Za-z0-9._-]*(?:/[A-Za-z0-9][A-Za-z0-9._-]*)*/?$";
const NON_EMPTY_TEXT = "^[^\\u0000-\\u0008\\u000a-\\u001f\\u007f]*\\S[^\\u0000-\\u0008\\u000a-\\u001f\\u007f]*$";
const MULTILINE_TEXT = "^[^\\u0000-\\u0008\\u000b-\\u001f\\u007f]*\\S[^\\u0000-\\u0008\\u000b-\\u001f\\u007f]*$";
const HTTPS_URL = "^https://[^\\s]+$";
const HEX_COLOR = "^#[0-9A-Fa-f]{6}$";
const TOKEN_NAME = "^[a-z][a-z0-9-]*$";
const SLUG = "^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$";

/** JSON Schema (Draft 2020-12) for a client brand's `brand/brand.json`. */
export const brandManifestSchema = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  $id: BRAND_MANIFEST_SCHEMA_ID,
  title: "Angle Brand Manifest v1",
  description:
    "Version 1 brand manifest (brand/brand.json) consumed by @angleos/brand/manifest createBrand() to produce @angleos/ui, @angleos/email, DESIGN.md and print outputs.",
  type: "object",
  additionalProperties: false,
  required: ["slug", "name", "palette", "colourways", "theme", "fonts", "logos", "publish"],
  properties: {
    $schema: {
      type: "string",
      minLength: 1,
      maxLength: 256,
      pattern: HTTPS_URL,
      description: "Optional JSON Schema URL for editor validation.",
    },
    slug: {
      type: "string",
      minLength: 1,
      maxLength: 64,
      pattern: SLUG,
      description: "URL-safe lowercase brand identifier used for cdn.anglehq.net/brands/<slug>/.",
    },
    name: {
      type: "string",
      minLength: 1,
      maxLength: 120,
      pattern: NON_EMPTY_TEXT,
      description: "Human-readable brand name.",
    },
    url: {
      type: "string",
      minLength: 1,
      maxLength: 256,
      pattern: HTTPS_URL,
      description: "Primary HTTPS website URL for the brand.",
    },
    address: {
      type: "string",
      minLength: 1,
      maxLength: 300,
      pattern: NON_EMPTY_TEXT,
      description: "Optional postal address for commercial email footers.",
    },
    palette: {
      type: "array",
      minItems: 1,
      description: "Named brand colours with hex values and roles.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "hex", "role"],
        properties: {
          token: {
            type: "string",
            minLength: 1,
            maxLength: 64,
            pattern: TOKEN_NAME,
          },
          name: {
            type: "string",
            minLength: 1,
            maxLength: 80,
            pattern: NON_EMPTY_TEXT,
          },
          hex: {
            type: "string",
            pattern: HEX_COLOR,
          },
          role: {
            type: "string",
            minLength: 1,
            maxLength: 240,
            pattern: NON_EMPTY_TEXT,
          },
        },
      },
    },
    colourways: {
      type: "object",
      minProperties: 1,
      propertyNames: {
        pattern: TOKEN_NAME,
      },
      description: "Approved logo colourways referencing palette tokens/names or #RRGGBB hex values.",
      additionalProperties: {
        type: "object",
        additionalProperties: false,
        required: ["mark", "word"],
        properties: {
          ground: {
            type: ["string", "null"],
            minLength: 1,
            maxLength: 80,
          },
          mark: {
            type: "string",
            minLength: 1,
            maxLength: 80,
            pattern: NON_EMPTY_TEXT,
          },
          word: {
            type: "string",
            minLength: 1,
            maxLength: 80,
            pattern: NON_EMPTY_TEXT,
          },
          note: {
            type: "string",
            minLength: 1,
            maxLength: 240,
            pattern: NON_EMPTY_TEXT,
          },
        },
      },
    },
    theme: {
      type: "string",
      minLength: 5,
      maxLength: 200,
      pattern: REL_CSS,
      description: "Relative path to the @angleos/ui semantic-token CSS theme file (e.g. theme.css).",
    },
    fonts: {
      type: "array",
      minItems: 1,
      description: "Brand font families, roles, optional self-hosted files and license identifiers.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["role", "family"],
        properties: {
          role: {
            enum: ["sans", "mono", "display", "serif"],
          },
          family: {
            type: "string",
            minLength: 1,
            maxLength: 120,
            pattern: NON_EMPTY_TEXT,
          },
          use: {
            type: "string",
            minLength: 1,
            maxLength: 240,
            pattern: NON_EMPTY_TEXT,
          },
          files: {
            type: "array",
            uniqueItems: true,
            items: {
              type: "string",
              minLength: 5,
              maxLength: 200,
              pattern: REL_FONT,
            },
          },
          license: {
            type: "string",
            minLength: 1,
            maxLength: 80,
            pattern: NON_EMPTY_TEXT,
          },
        },
      },
    },
    logos: {
      type: "object",
      additionalProperties: false,
      required: ["horizontal", "email"],
      description: "Vector SVG lockups and raster email header logos.",
      properties: {
        horizontal: {
          type: "string",
          minLength: 5,
          maxLength: 200,
          pattern: REL_SVG,
        },
        vertical: {
          type: "string",
          minLength: 5,
          maxLength: 200,
          pattern: REL_SVG,
        },
        icon: {
          type: "string",
          minLength: 5,
          maxLength: 200,
          pattern: REL_SVG,
        },
        wordmark: {
          type: "string",
          minLength: 5,
          maxLength: 200,
          pattern: REL_SVG,
        },
        dark: {
          type: "string",
          minLength: 5,
          maxLength: 200,
          pattern: REL_SVG,
        },
        "mono-dark": {
          type: "string",
          minLength: 5,
          maxLength: 200,
          pattern: REL_SVG,
        },
        "mono-light": {
          type: "string",
          minLength: 5,
          maxLength: 200,
          pattern: REL_SVG,
        },
        email: {
          type: "object",
          additionalProperties: false,
          required: ["light", "width", "height"],
          properties: {
            light: {
              type: "string",
              minLength: 5,
              maxLength: 200,
              pattern: REL_RASTER,
            },
            dark: {
              type: "string",
              minLength: 5,
              maxLength: 200,
              pattern: REL_RASTER,
            },
            width: {
              type: "integer",
              minimum: 1,
              maximum: 1200,
            },
            height: {
              type: "integer",
              minimum: 1,
              maximum: 600,
            },
            alt: {
              type: "string",
              minLength: 1,
              maxLength: 120,
              pattern: NON_EMPTY_TEXT,
            },
          },
        },
      },
    },
    rules: {
      type: "object",
      additionalProperties: false,
      description: "Logo clear-space, minimum on-screen widths, and brand do/don't rules.",
      properties: {
        clearSpace: {
          type: "string",
          minLength: 1,
          maxLength: 120,
          pattern: NON_EMPTY_TEXT,
        },
        minWidth: {
          type: "object",
          additionalProperties: false,
          properties: {
            horizontal: { type: "number", exclusiveMinimum: 0, maximum: 2000 },
            vertical: { type: "number", exclusiveMinimum: 0, maximum: 2000 },
            icon: { type: "number", exclusiveMinimum: 0, maximum: 2000 },
            wordmark: { type: "number", exclusiveMinimum: 0, maximum: 2000 },
          },
        },
        do: {
          type: "array",
          items: {
            type: "string",
            minLength: 1,
            maxLength: 400,
            pattern: NON_EMPTY_TEXT,
          },
        },
        dont: {
          type: "array",
          items: {
            type: "string",
            minLength: 1,
            maxLength: 400,
            pattern: NON_EMPTY_TEXT,
          },
        },
      },
    },
    publish: {
      type: "object",
      additionalProperties: false,
      required: ["public"],
      description: "Opt-in allow-list of relative paths or directories published to the CDN.",
      properties: {
        public: {
          type: "array",
          uniqueItems: true,
          items: {
            type: "string",
            minLength: 1,
            maxLength: 200,
            pattern: REL_PUBLISH,
          },
        },
      },
    },
    design: {
      type: "object",
      additionalProperties: false,
      description: "Optional prose and theme labels for DESIGN.md generation.",
      properties: {
        intro: {
          type: "string",
          minLength: 1,
          maxLength: 2000,
          pattern: MULTILINE_TEXT,
        },
        atmosphere: {
          type: "string",
          minLength: 1,
          maxLength: 2000,
          pattern: MULTILINE_TEXT,
        },
        themeNames: {
          type: "object",
          additionalProperties: false,
          properties: {
            light: { type: "string", minLength: 1, maxLength: 64, pattern: NON_EMPTY_TEXT },
            dark: { type: "string", minLength: 1, maxLength: 64, pattern: NON_EMPTY_TEXT },
          },
        },
      },
    },
  },
};

/** Pretty-printed JSON Schema for dist/schemas/brand-manifest-v1.json. */
export function formatBrandManifestSchema() {
  return JSON.stringify(brandManifestSchema, null, 2) + "\n";
}

// ---------------------------------------------------------------- ahead-of-time schema compiler

/**
 * Compiles a JSON Schema Draft 2020-12 object into standalone, zero-dependency ESM source exporting
 * `validateBrandManifest(data) -> { valid: boolean, errors: { path: string, message: string }[] }`.
 * Supports every keyword used in `brandManifestSchema` and throws if an unsupported keyword is added
 * so the schema and compiled validator can never drift silently.
 */
const SUPPORTED_KEYWORDS = new Set([
  "$schema",
  "$id",
  "title",
  "description",
  "type",
  "enum",
  "required",
  "properties",
  "additionalProperties",
  "propertyNames",
  "minProperties",
  "items",
  "minItems",
  "uniqueItems",
  "minLength",
  "maxLength",
  "pattern",
  "minimum",
  "maximum",
  "exclusiveMinimum",
]);

export function compileBrandManifestValidator(schema = brandManifestSchema) {
  const regexMap = new Map();
  let nextVar = 0;
  const fresh = (prefix) => `${prefix}${nextVar++}`;
  const reg = (pattern) => {
    if (!regexMap.has(pattern)) regexMap.set(pattern, `RE_${regexMap.size}`);
    return regexMap.get(pattern);
  };

  const lines = [];
  const emit = (indent, line) => lines.push(`${"  ".repeat(indent)}${line}`);

  function assertSupported(node, where) {
    for (const key of Object.keys(node)) {
      if (!SUPPORTED_KEYWORDS.has(key)) {
        throw new Error(`compileBrandManifestValidator: unsupported keyword "${key}" at ${where}`);
      }
    }
  }

  function compileNode(node, val, pathExpr, indent, where) {
    assertSupported(node, where);
    const types = node.type === undefined ? null : Array.isArray(node.type) ? node.type : [node.type];
    const isSimpleString =
      types &&
      ((types.length === 1 && types[0] === "string") || (types.length === 2 && types.includes("string") && types.includes("null"))) &&
      node.enum === undefined;

    if (isSimpleString) {
      const nullable = types.includes("null");
      const minL = node.minLength ?? "null";
      const maxL = node.maxLength ?? "null";
      const re = node.pattern !== undefined ? reg(node.pattern) : "null";
      const patStr = node.pattern !== undefined ? JSON.stringify(node.pattern) : "null";
      emit(indent, `checkStr(errors, ${val}, ${pathExpr}, ${nullable}, ${minL}, ${maxL}, ${re}, ${patStr});`);
      return;
    }

    if (types && types.length === 1 && (types[0] === "number" || types[0] === "integer")) {
      const isInt = types[0] === "integer";
      const min = node.minimum ?? "null";
      const exMin = node.exclusiveMinimum ?? "null";
      const max = node.maximum ?? "null";
      emit(indent, `checkNum(errors, ${val}, ${pathExpr}, ${isInt}, ${min}, ${exMin}, ${max});`);
      return;
    }

    if (node.enum !== undefined && !types) {
      emit(indent, `checkEnum(errors, ${val}, ${pathExpr}, ${JSON.stringify(node.enum)});`);
      return;
    }

    if (types && types.length === 1 && types[0] === "array") {
      emit(indent, `if (!Array.isArray(${val})) { errors.push({ path: ${pathExpr}, message: "must be array" }); } else {`);
      if (node.minItems !== undefined) {
        emit(indent + 1, `if (${val}.length < ${node.minItems}) errors.push({ path: ${pathExpr}, message: "must contain at least ${node.minItems} item(s)" });`);
      }
      if (node.uniqueItems) {
        emit(indent + 1, `checkUnique(errors, ${val}, ${pathExpr});`);
      }
      if (node.items) {
        const i = fresh("i");
        emit(indent + 1, `for (let ${i} = 0; ${i} < ${val}.length; ${i}++) {`);
        compileNode(node.items, `${val}[${i}]`, `${pathExpr} + "/" + ${i}`, indent + 2, `${where}.items`);
        emit(indent + 1, `}`);
      }
      emit(indent, `}`);
      return;
    }

    if (types && types.length === 1 && types[0] === "object") {
      emit(indent, `if (!isObj(${val})) { errors.push({ path: ${pathExpr}, message: "must be object" }); } else {`);
      const known = Object.keys(node.properties ?? {});
      if (node.required?.length) {
        emit(indent + 1, `checkReq(errors, ${val}, ${pathExpr}, ${JSON.stringify(node.required)});`);
      }
      if (node.minProperties !== undefined) {
        emit(indent + 1, `if (Object.keys(${val}).length < ${node.minProperties}) errors.push({ path: ${pathExpr}, message: "must have at least ${node.minProperties} property(ies)" });`);
      }
      if (node.propertyNames?.pattern) {
        assertSupported(node.propertyNames, `${where}.propertyNames`);
        const r = reg(node.propertyNames.pattern);
        emit(indent + 1, `checkKeyPattern(errors, ${val}, ${pathExpr}, ${r}, ${JSON.stringify(node.propertyNames.pattern)});`);
      }
      if (node.additionalProperties === false) {
        emit(indent + 1, `checkNoExtra(errors, ${val}, ${pathExpr}, ${JSON.stringify(known)});`);
      } else if (typeof node.additionalProperties === "object" && node.additionalProperties !== null) {
        const k = fresh("k");
        emit(indent + 1, `for (const ${k} of Object.keys(${val})) {`);
        if (known.length) emit(indent + 2, `if (${JSON.stringify(known)}.includes(${k})) continue;`);
        compileNode(
          node.additionalProperties,
          `${val}[${k}]`,
          `${pathExpr} + "/" + escPtr(${k})`,
          indent + 2,
          `${where}.additionalProperties`,
        );
        emit(indent + 1, `}`);
      }
      for (const [prop, propSchema] of Object.entries(node.properties ?? {})) {
        const escapedProp = prop.replace(/~/g, "~0").replace(/\//g, "~1");
        emit(indent + 1, `if (hasOwn(${val}, ${JSON.stringify(prop)})) {`);
        compileNode(propSchema, `${val}[${JSON.stringify(prop)}]`, `${pathExpr} + ${JSON.stringify(`/${escapedProp}`)}`, indent + 2, `${where}.properties.${prop}`);
        emit(indent + 1, `}`);
      }
      emit(indent, `}`);
      return;
    }

    throw new Error(`compileBrandManifestValidator: unhandled schema node at ${where}`);
  }

  compileNode(schema, "data", '""', 1, "$");

  const regexDecls = [...regexMap.entries()]
    .map(([pattern, name]) => `const ${name} = new RegExp(${JSON.stringify(pattern)}, "u");`)
    .join("\n");

  return [
    "// Ahead-of-time compiled validator for brand-manifest-v1.json.",
    "// Generated by packages/brand/src/manifest-schema.mjs (npm run build). Never edit by hand.",
    "// Zero runtime dependencies.",
    "",
    "const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);",
    'const isObj = (v) => typeof v === "object" && v !== null && !Array.isArray(v);',
    'const escPtr = (s) => String(s).replace(/~/g, "~0").replace(/\\//g, "~1");',
    "const cpLen = (s) => {",
    "  let n = 0;",
    "  for (let i = 0; i < s.length; i++) {",
    "    const c = s.charCodeAt(i);",
    "    if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length && s.charCodeAt(i + 1) >= 0xdc00 && s.charCodeAt(i + 1) <= 0xdfff) i++;",
    "    n++;",
    "  }",
    "  return n;",
    "};",
    "function checkStr(errors, v, p, nullable, minL, maxL, re, pat) {",
    "  if (nullable && v === null) return;",
    '  if (typeof v !== "string") { errors.push({ path: p, message: nullable ? "must be string or null" : "must be string" }); return; }',
    "  if (minL !== null || maxL !== null) {",
    "    const n = cpLen(v);",
    '    if (minL !== null && n < minL) errors.push({ path: p, message: `must have length >= ${minL}` });',
    '    if (maxL !== null && n > maxL) errors.push({ path: p, message: `must have length <= ${maxL}` });',
    "  }",
    '  if (re !== null && !re.test(v)) errors.push({ path: p, message: `must match pattern ${pat}` });',
    "}",
    "function checkNum(errors, v, p, isInt, min, exMin, max) {",
    '  if (typeof v !== "number" || (isInt ? !Number.isInteger(v) : !Number.isFinite(v))) {',
    '    errors.push({ path: p, message: isInt ? "must be integer" : "must be number" });',
    "    return;",
    "  }",
    '  if (min !== null && v < min) errors.push({ path: p, message: `must be >= ${min}` });',
    '  if (exMin !== null && v <= exMin) errors.push({ path: p, message: `must be > ${exMin}` });',
    '  if (max !== null && v > max) errors.push({ path: p, message: `must be <= ${max}` });',
    "}",
    "function checkEnum(errors, v, p, allowed) {",
    '  if (!allowed.includes(v)) errors.push({ path: p, message: `must be one of: ${allowed.join(", ")}` });',
    "}",
    "function checkUnique(errors, arr, p) {",
    "  const seen = new Set();",
    "  for (let i = 0; i < arr.length; i++) {",
    "    const k = JSON.stringify(arr[i]);",
    '    if (seen.has(k)) errors.push({ path: `${p}/${i}`, message: "must not contain duplicate items" });',
    "    else seen.add(k);",
    "  }",
    "}",
    "function checkReq(errors, obj, p, req) {",
    '  for (const k of req) if (!hasOwn(obj, k)) errors.push({ path: p, message: `missing required property "${k}"` });',
    "}",
    "function checkNoExtra(errors, obj, p, allowed) {",
    '  for (const k of Object.keys(obj)) if (!allowed.includes(k)) errors.push({ path: `${p}/${escPtr(k)}`, message: `unknown property ${JSON.stringify(k)}` });',
    "}",
    "function checkKeyPattern(errors, obj, p, re, pat) {",
    '  for (const k of Object.keys(obj)) if (!re.test(k)) errors.push({ path: `${p}/${escPtr(k)}`, message: `property name must match pattern ${pat}` });',
    "}",
    "",
    regexDecls,
    "",
    "/**",
    " * Validates a brand manifest object against brand-manifest-v1.json.",
    " * @param {unknown} data",
    " * @returns {{ valid: boolean, errors: { path: string, message: string }[] }}",
    " */",
    "export function validateBrandManifest(data) {",
    "  const errors = [];",
    ...lines,
    "  return { valid: errors.length === 0, errors };",
    "}",
    "",
  ].join("\n");
}
