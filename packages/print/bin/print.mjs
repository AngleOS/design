#!/usr/bin/env node
import { runPrintCli } from "../src/cli.mjs";

process.exit(await runPrintCli(process.argv.slice(2)));
