#!/usr/bin/env node
import { runClaude } from "../lib/run-claude.mjs";
runClaude("full", process.argv.slice(2));
