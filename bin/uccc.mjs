#!/usr/bin/env node
import { runClaude } from "../lib/run-claude.mjs";
runClaude("standard", process.argv.slice(2));
