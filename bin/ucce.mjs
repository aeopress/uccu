#!/usr/bin/env node
import { runClaude } from "../lib/run-claude.mjs";
runClaude("complete", process.argv.slice(2));
