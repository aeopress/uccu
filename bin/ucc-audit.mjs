#!/usr/bin/env node
import { runAuditCli } from "../lib/audit-summary.mjs";
runAuditCli(process.argv.slice(2), process.env);
