#!/usr/bin/env node
// sideeye CLI — installs the skill into a host, or answers routing questions directly.
// Node builtins only. No dependencies, on purpose: this runs via npx on machines
// that have installed nothing.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { routeTicket } from "../scripts/routing.mjs";

const root = path.resolve(import.meta.dirname, "..");
const source = path.join(root, "skills", "sideeye");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));

// Claude's path is documented and stable. Codex discovers skills from a directory
// that varies by setup, so it reads CODEX_HOME when set rather than assuming one.
// Any layout not covered here is reachable with an explicit path argument.
const TARGETS = {
  claude: () => path.join(os.homedir(), ".claude", "skills", "sideeye"),
  project: () => path.join(process.cwd(), ".claude", "skills", "sideeye"),
  codex: () => path.join(process.env.CODEX_HOME || path.join(os.homedir(), ".codex"), "skills", "sideeye"),
};

const HELP = `sideeye ${pkg.version}

  A skeptical staff-engineer lens for architecture, backend, and API decisions.
  SELECT mode picks patterns before you build. REVIEW mode judges what exists.

USAGE
  sideeye install [target]     install the skill into a host
  sideeye route <text>         show which catalogs and candidates a request routes to
  sideeye where                print resolved install paths
  sideeye --version
  sideeye --help

INSTALL TARGETS
  claude       ~/.claude/skills/sideeye              (default)
  project      ./.claude/skills/sideeye
  codex        $CODEX_HOME/skills/sideeye, else ~/.codex/skills/sideeye
  <path>       any directory you name

  SKILL.md and references/ are copied together. A skill installed without
  references/ loads nothing, so they are never separated.

EXAMPLES
  npx sideeye install
  npx sideeye install codex
  npx sideeye install ~/some/other/skills/sideeye
  npx sideeye route "the approve button must not double-charge"
`;

function resolveTarget(arg) {
  if (!arg) return TARGETS.claude();
  if (TARGETS[arg]) return TARGETS[arg]();
  return path.resolve(arg.startsWith("~") ? arg.replace(/^~/, os.homedir()) : arg);
}

function install(arg) {
  const dest = resolveTarget(arg);
  if (!fs.existsSync(source)) {
    console.error(`sideeye: cannot find skill source at ${source}`);
    process.exit(1);
  }
  const existed = fs.existsSync(dest);
  fs.mkdirSync(dest, { recursive: true });

  // Replace what this package owns, and nothing else.
  //
  // references/ is wiped before copying because the catalogs are generated: a
  // leftover file from an older version still loads, and a stale pattern card is
  // worse than a missing one. SKILL.md is overwritten in place.
  //
  // Anything else in the directory is left alone. People keep their own notes
  // next to an installed skill, and an installer that quietly deletes them is
  // doing more than it was asked to.
  fs.rmSync(path.join(dest, "references"), { recursive: true, force: true });
  fs.cpSync(source, dest, { recursive: true });

  const files = fs.readdirSync(path.join(dest, "references")).length;
  console.log(`${existed ? "reinstalled" : "installed"} sideeye ${pkg.version}`);
  console.log(`  ${dest}`);
  console.log(`  SKILL.md + ${files} reference files`);
  if (arg === "codex" && !process.env.CODEX_HOME) {
    console.log(`\n  CODEX_HOME is unset, so this used ~/.codex. If your Codex reads`);
    console.log(`  skills from elsewhere, rerun with that path: sideeye install <path>`);
  }
}

function route(text) {
  if (!text) {
    console.error("sideeye: route needs text. Example:\n  sideeye route \"do I need a queue here\"");
    process.exit(1);
  }
  const r = routeTicket(text);
  console.log(`mode        ${r.mode}`);
  console.log(`catalogs    ${r.domains.join(", ") || "(none matched)"}`);
  console.log(`candidates  ${r.candidates.join(", ") || "(none)"}`);
  const rejected = Object.entries(r.verdicts).filter(([, v]) => v === "Reject");
  if (rejected.length) console.log(`rejected    ${rejected.map(([id]) => id).join(", ")}`);
  if (r.mode === "UNKNOWN") {
    console.log(`\nNothing routed. That is a real answer: no catalog pattern`);
    console.log(`claims this problem, so reach for one only if you can name the pressure.`);
  }
}

const [cmd, ...rest] = process.argv.slice(2);

switch (cmd) {
  case "install":
    install(rest[0]);
    break;
  case "route":
    route(rest.join(" "));
    break;
  case "where":
    for (const [name, fn] of Object.entries(TARGETS)) {
      console.log(`${name.padEnd(9)} ${fn()}`);
    }
    break;
  case "--version":
  case "-v":
    console.log(pkg.version);
    break;
  case "--help":
  case "-h":
  case undefined:
    console.log(HELP);
    break;
  default:
    console.error(`sideeye: unknown command "${cmd}"\n`);
    console.log(HELP);
    process.exit(1);
}
