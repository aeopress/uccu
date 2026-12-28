#!/usr/bin/env node
import { runClaude } from "../lib/run-claude.mjs";
runClaude("isolated", process.argv.slice(2));
