// The commit this Storybook was built from, on the Welcome page's footer (Welcome.mdx). The deploy writes `build.json`
// (`{"sha", "built_at"}`) beside index.html (.github/workflows/deploy.yml), so
// https://design.angle.internal/build.json and this line both name the live release (design#204). `storybook dev`
// and a local build have no build.json: no line.
import { useEffect, useState } from "react";

export const REPO = "https://github.com/AngleOS/design";

export type Build = { sha: string; built_at: string };

/** `build.json`'s fields, or null when it's missing or malformed. */
export function parseBuild(value: unknown): Build | null {
  if (typeof value !== "object" || value === null) return null;
  const { sha, built_at } = value as Record<string, unknown>;
  if (typeof sha !== "string" || !/^[0-9a-f]{7,40}$/.test(sha)) return null;
  if (typeof built_at !== "string" || Number.isNaN(Date.parse(built_at))) return null;
  return { sha, built_at };
}

/** "10 Dec 2026, 21:09 UTC". */
export function builtAt(iso: string) {
  const time = new Date(iso).toLocaleString("en-GB", { timeZone: "UTC", dateStyle: "medium", timeStyle: "short" });
  return `${time} UTC`;
}

export function BuildInfo({ build }: { build: Build }) {
  return (
    <>
      Built from{" "}
      <a href={`${REPO}/commit/${build.sha}`} target="_blank" rel="noreferrer" className="underline underline-offset-2">
        <code>{build.sha.slice(0, 7)}</code>
      </a>{" "}
      on <time dateTime={build.built_at}>{builtAt(build.built_at)}</time>.{" "}
    </>
  );
}

/** Fetches the site's build.json (next to iframe.html, which renders this page) and shows it, or nothing. */
export function LiveBuild() {
  const [build, setBuild] = useState<Build | null>(null);
  useEffect(() => {
    let live = true;
    fetch("./build.json", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((json) => live && setBuild(parseBuild(json)))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return build ? <BuildInfo build={build} /> : null;
}
