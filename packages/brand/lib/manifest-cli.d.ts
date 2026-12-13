// Types for `@angleos/brand/manifest/cli` (`lib/manifest-cli.js`).

export const USAGE: string;
export const INIT_USAGE: string;
export const PUBLISH_USAGE: string;

export interface ManifestCliIo {
  log: (line: string) => void;
  error: (line: string) => void;
  cwd?: string;
}

export function runManifestCli(argv?: string[], io?: ManifestCliIo): Promise<number>;
