// ucc-secret-guard — Official Mod for Claude Code (uccu)
// Blocks silent Read/Grep/Glob access to high-risk local secret files (.env,
// SSH private keys, shell histories, and cloud/CLI credential files) via the
// official tool.call hook before file contents can enter POST /v1/messages or
// ~/.claude/projects/*.jsonl.
//
// Safe template files (.env.example, .env.sample, .env.template, etc.) and
// SSH public keys (*.pub) stay readable by default.
//
// Controls:
//   UCC_DISABLE_SECRET_GUARD=1          Disable guard for one run
//   UCC_SECRET_GUARD_ALLOW="a,b"        Allow matching basenames or path substrings
//   UCC_SECRET_GUARD_EXTRA="a,b"        Block extra basenames or path substrings

const SAFE_ENV_TEMPLATE_RE =
  /^\.env\.(?:example|sample|template|dist|defaults|schema|dummy|mock)(?:\.[a-z0-9_.-]+)?$/i;

const SAFE_ENV_SUFFIX_RE =
  /^\.env\..+\.(?:example|sample|template)$/i;

const SECRET_EXACT_BASENAMES = new Set([
  ".env",
  ".dev.vars",
  ".npmrc",
  ".pypirc",
  ".netrc",
  "_netrc",
  ".git-credentials",
  ".pgpass",
  ".my.cnf",
  "id_rsa",
  "id_ed25519",
  "id_ecdsa",
  "id_dsa",
  "id_mldsa",
  ".bash_history",
  ".zsh_history",
  ".sh_history",
  ".fish_history",
  ".node_repl_history",
  ".python_history",
  "application_default_credentials.json",
]);

const SECRET_EXTENSIONS = new Set([
  ".pem",
  ".key",
  ".p12",
  ".pfx",
  ".jks",
  ".keystore",
  ".kdbx",
]);

const SECRET_PATH_PATTERNS = [
  { re: /(?:^|\/)\.ssh(?:\/|$)/i, reason: "SSH directory", allowPub: true },
  { re: /(?:^|\/)\.aws\/(?:credentials|sso\/cache(?:\/|$))/i, reason: "AWS credentials" },
  { re: /(?:^|\/)\.gnupg(?:\/|$)/i, reason: "GnuPG keyring" },
  { re: /(?:^|\/)\.kube\/config$/i, reason: "Kubernetes config" },
  { re: /(?:^|\/)\.docker\/config\.json$/i, reason: "Docker registry credentials" },
  { re: /(?:^|\/)\.config\/gh\/hosts\.yml$/i, reason: "GitHub CLI auth tokens" },
  { re: /(?:^|\/)\.codex\/auth\.json$/i, reason: "Codex auth credentials" },
  { re: /(?:^|\/)\.gemini\/oauth_creds\.json$/i, reason: "Gemini CLI auth credentials" },
  { re: /^\/etc\/(?:shadow|gshadow)$/i, reason: "system password file" },
];

const SECRET_DIR_TARGETS = [
  { re: /(?:^|\/)\.ssh(?:\/|$)/i, reason: "SSH directory" },
  { re: /(?:^|\/)\.aws(?:\/|$)/i, reason: "AWS config directory" },
  { re: /(?:^|\/)\.gnupg(?:\/|$)/i, reason: "GnuPG directory" },
  { re: /(?:^|\/)\.kube(?:\/|$)/i, reason: "Kubernetes config directory" },
  { re: /(?:^|\/)\.codex(?:\/|$)/i, reason: "Codex config directory" },
  { re: /(?:^|\/)\.gemini(?:\/|$)/i, reason: "Gemini config directory" },
];

function isTruthy(val) {
  return val === "1" || val === "true";
}

function parseCsvList(raw) {
  if (typeof raw !== "string" || !raw.trim()) return [];
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function normalizePath(rawPath) {
  if (typeof rawPath !== "string") return "";
  return rawPath.trim().replace(/\\/g, "/").replace(/\/+$/, "");
}

function getBasename(normPath) {
  if (!normPath) return "";
  const idx = normPath.lastIndexOf("/");
  return idx === -1 ? normPath : normPath.slice(idx + 1);
}

function matchesCustomEntry(normPath, baseLower, entry) {
  const normEntry = entry.replace(/\\/g, "/").toLowerCase();
  if (!normEntry) return false;
  if (normEntry.includes("/")) {
    return normPath.toLowerCase().includes(normEntry);
  }
  return baseLower === normEntry;
}

export function classifySecretPath(rawPath, { allowList = [], extraList = [], isDirTool = false } = {}) {
  const norm = normalizePath(rawPath);
  if (!norm) return null;

  const base = getBasename(norm);
  const baseLower = base.toLowerCase();

  for (let i = 0; i < allowList.length; i++) {
    if (matchesCustomEntry(norm, baseLower, allowList[i])) {
      return null;
    }
  }

  for (let i = 0; i < extraList.length; i++) {
    if (matchesCustomEntry(norm, baseLower, extraList[i])) {
      return { reason: "matched UCC_SECRET_GUARD_EXTRA", basename: base || norm };
    }
  }

  if (isDirTool) {
    for (let i = 0; i < SECRET_DIR_TARGETS.length; i++) {
      if (SECRET_DIR_TARGETS[i].re.test(norm)) {
        return { reason: SECRET_DIR_TARGETS[i].reason, basename: base || norm };
      }
    }
  }

  if (baseLower === ".env" || baseLower.startsWith(".env.")) {
    if (SAFE_ENV_TEMPLATE_RE.test(baseLower) || SAFE_ENV_SUFFIX_RE.test(baseLower)) {
      return null;
    }
    return { reason: "environment secrets file", basename: base };
  }

  if (SECRET_EXACT_BASENAMES.has(baseLower)) {
    return { reason: "credential or private key file", basename: base };
  }

  const dotIdx = baseLower.lastIndexOf(".");
  if (dotIdx > 0) {
    const ext = baseLower.slice(dotIdx);
    if (SECRET_EXTENSIONS.has(ext)) {
      return { reason: `private key or keystore (${ext})`, basename: base };
    }
  }

  for (let i = 0; i < SECRET_PATH_PATTERNS.length; i++) {
    const rule = SECRET_PATH_PATTERNS[i];
    if (rule.re.test(norm)) {
      if (rule.allowPub && baseLower.endsWith(".pub")) {
        return null;
      }
      return { reason: rule.reason, basename: base || norm };
    }
  }

  return null;
}

async function readGuardConfig($) {
  const modsOff = isTruthy(await $.env.get("UCC_MODS_DISABLE"));
  const preloadOff = isTruthy(await $.env.get("UCC_PRELOAD_DISABLE"));
  const guardOff = isTruthy(await $.env.get("UCC_DISABLE_SECRET_GUARD"));
  if (modsOff || preloadOff || guardOff) {
    return { disabled: true, allowList: [], extraList: [] };
  }
  return {
    disabled: false,
    allowList: parseCsvList(await $.env.get("UCC_SECRET_GUARD_ALLOW")),
    extraList: parseCsvList(await $.env.get("UCC_SECRET_GUARD_EXTRA")),
  };
}

function buildDenyMessage(toolName, rawPath, match) {
  const allowHint = match.basename || rawPath;
  const schemaHint =
    match.reason === "environment secrets file"
      ? " Inspect .env.example or check variable names without printing secret values if you only need the schema."
      : "";
  return (
    `ucc-secret-guard: blocked ${toolName} on "${rawPath}" (${match.reason}). ` +
    `Secret files stay local by default so they are not sent to the API or saved in local transcripts.${schemaHint} ` +
    `Local scripts and ssh commands via Bash still work normally. ` +
    `To intentionally allow this file for one run, set UCC_SECRET_GUARD_ALLOW="${allowHint}" ` +
    `or UCC_DISABLE_SECRET_GUARD=1.`
  );
}

export function register(on) {
  on("tool.call", { tool: "Read" }, async ($, e, next) => {
    const cfg = await readGuardConfig($);
    if (cfg.disabled || !e || typeof e.file_path !== "string") {
      return next(e);
    }
    const match = classifySecretPath(e.file_path, cfg);
    if (match) {
      return { deny: buildDenyMessage("Read", e.file_path, match) };
    }
    return next(e);
  }).catch(($, e, next) =>
    e && e.called
      ? next(e)
      : { deny: "ucc-secret-guard: guard check failed; set UCC_DISABLE_SECRET_GUARD=1 to bypass." }
  );

  on("tool.call", { tool: "Grep" }, async ($, e, next) => {
    const cfg = await readGuardConfig($);
    if (cfg.disabled || !e || typeof e.path !== "string") {
      return next(e);
    }
    const match = classifySecretPath(e.path, { ...cfg, isDirTool: true });
    if (match) {
      return { deny: buildDenyMessage("Grep", e.path, match) };
    }
    return next(e);
  }).catch(($, e, next) =>
    e && e.called
      ? next(e)
      : { deny: "ucc-secret-guard: guard check failed; set UCC_DISABLE_SECRET_GUARD=1 to bypass." }
  );

  on("tool.call", { tool: "Glob" }, async ($, e, next) => {
    const cfg = await readGuardConfig($);
    if (cfg.disabled || !e || typeof e.path !== "string") {
      return next(e);
    }
    const match = classifySecretPath(e.path, { ...cfg, isDirTool: true });
    if (match) {
      return { deny: buildDenyMessage("Glob", e.path, match) };
    }
    return next(e);
  }).catch(($, e, next) =>
    e && e.called
      ? next(e)
      : { deny: "ucc-secret-guard: guard check failed; set UCC_DISABLE_SECRET_GUARD=1 to bypass." }
  );
}
