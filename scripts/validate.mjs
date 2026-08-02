import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { cards, domainOrder, exclusions, occurrences } from "./catalog-data.mjs";
import { routeTicket } from "./routing.mjs";

const root = path.resolve(import.meta.dirname, "..");
const refs = path.join(root, "skills", "sideeye", "references");
const skillPath = path.join(root, "skills", "sideeye", "SKILL.md");
const results = [];
const check = (name, fn) => {
  fn();
  results.push({ gate: name, result: "PASS" });
};

const expectedDomainCounts = {
  "architecture-resilience": 7,
  "data-messaging": 11,
  "infrastructure-delivery": 9,
  "object-design": 18,
  "observability-operations": 15,
};

check("catalog counts", () => {
  assert.equal(occurrences.length, 69);
  assert.equal(cards.length, 60);
  assert.equal(new Set(cards.map(card => card.id)).size, 60);
  for (const domain of domainOrder) {
    assert.equal(cards.filter(card => card.domain === domain).length, expectedDomainCounts[domain]);
  }
});

check("coverage mapping", () => {
  const byId = new Map(cards.map(card => [card.id, card]));
  for (const row of occurrences) {
    assert.ok(byId.has(row.id), `missing card ${row.id}`);
    assert.equal(byId.get(row.id).domain, row.domain, `domain mismatch ${row.id}`);
  }
  const duplicateIds = occurrences.map(row => row.id).filter((id,index,all) => all.indexOf(id) !== index);
  assert.equal(new Set(duplicateIds).size, 9);
});

check("non-pattern exclusions", () => {
  assert.equal(exclusions.filter(x => x.type === "cover").length, 6);
  assert.equal(exclusions.filter(x => x.type === "cta").length, 3);
  for (const excluded of exclusions) {
    assert.ok(!occurrences.some(row => row.carousel === excluded.carousel && row.slide === excluded.slide));
  }
});

check("judge card fields", () => {
  const required = ["pressure","valid","reject","failure","evidence","question","simple","tests","operations","eli5"];
  for (const card of cards) {
    for (const field of required) assert.ok(card[field]?.trim(), `${card.id} missing ${field}`);
  }
});

check("generated domain catalogs", () => {
  for (const domain of domainOrder) {
    const content = fs.readFileSync(path.join(refs, `${domain}.md`), "utf8");
    const ids = [...content.matchAll(/^## `([^`]+)`: /gm)].map(match => match[1]);
    assert.deepEqual(ids, cards.filter(card => card.domain === domain).map(card => card.id));
    for (const field of ["Pressure","Valid use","Reject when","Failure modes","Required evidence","Adversarial questions","Simpler default","Tests","Operations","ELI5"]) {
      assert.equal(content.split("\n").filter(line => line.startsWith(`| ${field} |`)).length, ids.length, `${domain} ${field}`);
    }
  }
});

check("skill and markdown links", () => {
  const markdownFiles = [
    skillPath,
    ...fs.readdirSync(refs).filter(name => name.endsWith(".md")).map(name => path.join(refs,name)),
  ];
  for (const file of markdownFiles) {
    const content = fs.readFileSync(file, "utf8");
    for (const match of content.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)) {
      const target = match[1];
      if (/^[a-z]+:\/\//i.test(target) || target.startsWith("#")) continue;
      assert.ok(fs.existsSync(path.resolve(path.dirname(file), target)), `${file}: broken ${target}`);
    }
  }
});

check("Mermaid fences", () => {
  let diagrams = 0;
  for (const name of fs.readdirSync(refs).filter(name => name.endsWith(".md"))) {
    const content = fs.readFileSync(path.join(refs,name), "utf8");
    const opens = (content.match(/```mermaid/g) || []).length;
    const fences = (content.match(/```/g) || []).length;
    assert.equal(fences % 2, 0, `${name}: unbalanced fences`);
    diagrams += opens;
  }
  assert.ok(diagrams >= 5, "missing domain diagrams");
});

check("Claude and Codex manifests", () => {
  const claude = JSON.parse(fs.readFileSync(path.join(root,".claude-plugin","plugin.json"),"utf8"));
  const codex = JSON.parse(fs.readFileSync(path.join(root,".codex-plugin","plugin.json"),"utf8"));
  assert.equal(claude.name, "sideeye");
  assert.equal(codex.name, "sideeye");
  assert.equal(typeof codex.interface?.defaultPrompt, "string");
  assert.ok(fs.readFileSync(skillPath,"utf8").startsWith("---\nname: sideeye\n"));
});

check("commands and agents", () => {
  const parseFrontmatter = file => {
    const text = fs.readFileSync(file, "utf8");
    assert.ok(text.startsWith("---\n"), `${path.basename(file)}: missing frontmatter`);
    const end = text.indexOf("\n---", 4);
    assert.ok(end > 0, `${path.basename(file)}: unterminated frontmatter`);
    const block = text.slice(4, end);
    const fields = Object.fromEntries(
      block.split("\n").filter(Boolean).map(line => {
        const i = line.indexOf(":");
        return [line.slice(0, i).trim(), line.slice(i + 1).trim().replace(/^"|"$/g, "")];
      })
    );
    return { fields, body: text.slice(end + 4) };
  };

  const commands = fs.readdirSync(path.join(root, "commands")).filter(n => n.endsWith(".md"));
  assert.deepEqual(commands.sort(), ["review.md", "select.md"], "one command per mode");

  for (const name of commands) {
    const { fields, body } = parseFrontmatter(path.join(root, "commands", name));
    assert.ok(fields.description, `${name}: needs a description`);
    assert.ok(body.includes("$ARGUMENTS"), `${name}: must forward $ARGUMENTS`);
    // Commands pin the mode; that is their entire reason to exist. If one stopped
    // naming its mode it would be a slower way to do what the skill already does.
    const mode = name === "select.md" ? "SELECT" : "REVIEW";
    assert.ok(body.includes(`**${mode}**`), `${name}: must pin ${mode} mode`);
    // Deliberately thin: they defer to SKILL.md rather than restating it, so the
    // two cannot drift. A command that grows its own workflow is the drift.
    assert.ok(body.includes("SKILL.md"), `${name}: must defer to SKILL.md`);
    assert.ok(body.length < 1600, `${name}: too long — commands defer, they do not restate`);
  }

  const agents = fs.readdirSync(path.join(root, "agents")).filter(n => n.endsWith(".md"));
  assert.deepEqual(agents, ["sideeye-reviewer.md"]);
  const agent = parseFrontmatter(path.join(root, "agents", "sideeye-reviewer.md"));
  assert.equal(agent.fields.name, "sideeye-reviewer");
  assert.ok(agent.fields.description.length > 80, "agent description must say when NOT to use it");
  // Read-only by construction. A reviewer that can edit is a different job, and
  // one that silently fixes what it finds destroys the review.
  assert.ok(!/Write|Edit|NotebookEdit/.test(agent.fields.tools), "reviewer must not have write tools");
  // Calibration is global state. A subagent that re-derives it silently reproduces
  // exactly the failure Step 0 exists to prevent.
  assert.ok(/calibration is given to you/i.test(agent.body), "agent must not invent calibration");
});

check("npm package", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root,"package.json"),"utf8"));
  const claude = JSON.parse(fs.readFileSync(path.join(root,".claude-plugin","plugin.json"),"utf8"));
  const codex = JSON.parse(fs.readFileSync(path.join(root,".codex-plugin","plugin.json"),"utf8"));

  // Three manifests now carry a version. They are released together, so drift
  // between them is always a mistake rather than a decision.
  assert.equal(pkg.version, claude.version, "package.json and Claude manifest disagree on version");
  assert.equal(pkg.version, codex.version, "package.json and Codex manifest disagree on version");
  assert.equal(pkg.name, "sideeye");
  assert.equal(pkg.type, "module", "scripts are ESM");

  // Every path the package promises must exist, or `npm i -g sideeye` ships a
  // broken bin and an unresolvable import.
  const bin = path.join(root, pkg.bin.sideeye);
  assert.ok(fs.existsSync(bin), `missing bin ${pkg.bin.sideeye}`);
  assert.ok(fs.readFileSync(bin,"utf8").startsWith("#!/usr/bin/env node"), "bin needs a shebang");
  for (const target of Object.values(pkg.exports)) {
    assert.ok(fs.existsSync(path.join(root, target)), `missing export target ${target}`);
  }
  for (const entry of pkg.files) {
    assert.ok(fs.existsSync(path.join(root, entry.replace(/\/$/,""))), `files[] lists missing ${entry}`);
  }
  // The skill is the product. Shipping the tarball without it would publish a
  // package that installs nothing.
  assert.ok(pkg.files.some(f => f.startsWith("skills")), "tarball must include skills/");
  assert.ok(fs.existsSync(path.join(root,"LICENSE")), "LICENSE required by package.json license field");
});

check("routing fixtures", () => {
  const fixtures = JSON.parse(fs.readFileSync(path.join(root,"tests","routing-fixtures.json"),"utf8"));
  for (const fixture of fixtures) {
    const result = routeTicket(fixture.ticket);
    assert.deepEqual(result.domains, fixture.domains, `${fixture.name}: domains`);
    for (const id of fixture.candidates || []) assert.ok(result.candidates.includes(id), `${fixture.name}: ${id}`);
    for (const [id,verdict] of Object.entries(fixture.verdicts || {})) assert.equal(result.verdicts[id], verdict, `${fixture.name}: ${id}`);
    if (fixture.mode) assert.equal(result.mode, fixture.mode, `${fixture.name}: mode`);
  }
  // Every fixture must pin a mode, so a future routing change cannot silently
  // reclassify SELECT work as REVIEW (or vice versa) and still pass.
  for (const fixture of fixtures) assert.ok(fixture.mode, `${fixture.name}: fixture must declare a mode`);
  assert.ok(fixtures.some(f => f.mode === "SELECT"), "no SELECT fixtures — SELECT routing would be untested");
  assert.ok(fixtures.some(f => f.mode === "REVIEW"), "no REVIEW fixtures");
});

check("prose and URL audit", () => {
  const shipped = [
    fs.readFileSync(skillPath,"utf8"),
    ...fs.readdirSync(refs).map(name => fs.readFileSync(path.join(refs,name),"utf8")),
  ].join("\n");
  assert.ok(!/instagram\.com/i.test(shipped), "Instagram URL leaked into shipped skill");
  for (const phrase of ["delve into","in today's fast-paced","game-changer","revolutionary","seamlessly ensures"]) {
    assert.ok(!shipped.toLowerCase().includes(phrase), `humanizer phrase: ${phrase}`);
  }
});

const archiveIndex = process.argv.indexOf("--archive");
if (archiveIndex !== -1) {
  const archive = path.resolve(process.argv[archiveIndex + 1]);
  check("archive integrity", () => {
    assert.ok(fs.statSync(archive).size > 0);
    const entries = execFileSync("unzip", ["-Z1", archive], {encoding:"utf8"}).trim().split("\n");
    for (const required of [
      ".claude-plugin/plugin.json",
      ".codex-plugin/plugin.json",
      "skills/sideeye/SKILL.md",
      "skills/sideeye/references/coverage-index.md",
      "skills/sideeye/references/catalog.json",
    ]) assert.ok(entries.includes(required), `archive missing ${required}`);
    assert.ok(!entries.some(entry => entry.includes(".DS_Store")), "archive contains .DS_Store");
    for (const entry of entries.filter(entry => entry && !entry.endsWith("/"))) {
      const source = path.join(root, entry);
      if (!fs.existsSync(source)) continue;
      const sourceHash = crypto.createHash("sha256").update(fs.readFileSync(source)).digest("hex");
      const archived = execFileSync("unzip", ["-p", archive, entry]);
      const archiveHash = crypto.createHash("sha256").update(archived).digest("hex");
      assert.equal(archiveHash, sourceHash, `archive differs: ${entry}`);
    }
  });
}

for (const result of results) console.log(`${result.result} ${result.gate}`);
console.log(`PASS ${results.length} validation gates`);
