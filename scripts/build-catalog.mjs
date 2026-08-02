import fs from "node:fs";
import path from "node:path";
import { cards, domainMeta, domainOrder, exclusions, occurrences } from "./catalog-data.mjs";

const root = path.resolve(import.meta.dirname, "..");
const refs = path.join(root, "skills", "sideeye", "references");
fs.mkdirSync(refs, { recursive: true });

const fields = [
  ["Pressure","pressure"], ["Valid use","valid"], ["Reject when","reject"],
  ["Failure modes","failure"], ["Required evidence","evidence"],
  ["Adversarial questions","question"], ["Simpler default","simple"],
  ["Tests","tests"], ["Operations","operations"], ["ELI5","eli5"],
];

for (const domain of domainOrder) {
  const meta = domainMeta[domain];
  const domainCards = cards.filter(card => card.domain === domain);
  const body = [
    `# ${meta.title}`,
    "",
    "Load this catalog only when ticket signals match this domain. A pattern name is a candidate, not a verdict.",
    "",
    "```mermaid",
    meta.diagram,
    "```",
    "",
    ...domainCards.flatMap(card => [
      `## \`${card.id}\`: ${card.title}`,
      "",
      "| Judge field | Guidance |",
      "|---|---|",
      ...fields.map(([label,key]) => `| ${label} | ${card[key]} |`),
      "",
    ]),
  ].join("\n");
  fs.writeFileSync(path.join(refs, `${domain}.md`), `${body}\n`);
}

const coverageRows = occurrences.map(o =>
  `| ${o.carousel} | ${o.slide} | ${o.label} | \`${o.id}\` | ${o.domain} | ${o.status} |`
);
const duplicateIds = [...new Set(occurrences.map(o => o.id).filter((id, index, all) => all.indexOf(id) !== index))].sort();
const exclusionRows = exclusions.map(x => `| ${x.carousel} | ${x.slide} | ${x.type} |`);
const coverage = [
  "# Pattern Coverage Index",
  "",
  "Always load this file with the judge protocol. It preserves source occurrences while each canonical card lives in one domain catalog.",
  "",
  "## Coverage",
  "",
  "| Carousel topic | Slide | Original label | Canonical concept ID | Domain | Verification status |",
  "|---|---:|---|---|---|---|",
  ...coverageRows,
  "",
  "## Excluded non-pattern slides",
  "",
  "| Carousel topic | Slide | Classification |",
  "|---|---:|---|",
  ...exclusionRows,
  "",
  "Six covers and three explicit CTA slides are excluded. Three additional closing \"wrap\" slides are also non-pattern content.",
  "",
  "## Normalization",
  "",
  `- Occurrences: ${occurrences.length}`,
  `- Canonical concepts: ${cards.length}`,
  `- Repeated canonical IDs: ${duplicateIds.map(id => `\`${id}\``).join(", ")}`,
  "- `Health Check API` and `Liveness & Readiness Probes` normalize to `liveness-readiness` because both are judged by the action a platform takes on the signal.",
  "- The combined source label `Inbox-Outbox Pattern` maps to the consumer-side `inbox-pattern`; the separate advanced-backend `Outbox Pattern` maps to `transactional-outbox`.",
  "",
].join("\n");
fs.writeFileSync(path.join(refs, "coverage-index.md"), `${coverage}\n`);

const corpus = { schemaVersion: 1, occurrences, cards: cards.map(({domain,id,title}) => ({domain,id,title})), exclusions };
fs.writeFileSync(path.join(refs, "catalog.json"), `${JSON.stringify(corpus, null, 2)}\n`);
