export interface PrintCliIO {
  log?: (message: string) => void;
  error?: (message: string) => void;
}

export function runPrintCli(args: string[], io?: PrintCliIO): Promise<number>;
