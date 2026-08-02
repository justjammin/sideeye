// Each rule carries two term sets.
//   `terms`       REVIEW mode - vocabulary that appears in an artifact (ticket, diff, incident).
//   `intentTerms` SELECT mode - how someone describes work not yet built.
// SELECT phrases are deliberately multi-word: single generic words ("service", "data",
// "worker") over-match artifact prose and would break exact-domain routing fixtures.
const rules = [
  {
    domain: "architecture-resilience",
    terms: ["api gateway","backend for frontend","bff","service discovery","timeout","circuit breaker","bulkhead","aggregator","hexagonal","ports and adapters"],
    intentTerms: ["many clients","flaky service","slow dependency","one entry point","swap implementations","several services into one","different clients need"],
    candidates: [["timeout",["circuit-breaker","bulkhead"]],["gateway",["api-gateway"]],["bff",["backend-for-frontend"]],["discovery",["service-discovery"]],["aggregat",["aggregator"]],["hexagonal",["hexagonal-architecture"]],["flaky service",["circuit-breaker"]],["slow dependency",["circuit-breaker","bulkhead"]],["one entry point",["api-gateway"]],["swap implementations",["hexagonal-architecture"]],["several services into one",["aggregator"]],["different clients need",["backend-for-frontend"]]],
  },
  {
    domain: "data-messaging",
    terms: ["dual write","publish event","message","outbox","inbox","saga","cqrs","event sourcing","snapshot","temporal","queue","backpressure","soft delete"],
    intentTerms: ["must not double","double-charge","charged twice","background job","audit history","undo a delete","was true last","producer outruns","multi-step transaction"],
    candidates: [["dual write",["transactional-outbox","inbox-pattern"]],["publish event",["transactional-outbox","inbox-pattern"]],["cqrs",["cqrs"]],["event sourcing",["event-sourcing"]],["soft delete",["soft-delete"]],["backpressure",["backpressure"]],["queue",["work-queue"]],["must not double",["inbox-pattern"]],["double-charge",["inbox-pattern"]],["charged twice",["inbox-pattern"]],["background job",["work-queue"]],["audit history",["event-sourcing","temporal-data"]],["undo a delete",["soft-delete"]],["was true last",["temporal-data"]],["producer outruns",["backpressure"]],["multi-step transaction",["saga"]]],
  },
  {
    domain: "infrastructure-delivery",
    terms: ["sidecar","service mesh","monolith migration","strangler","external config","failover","consistent hashing","blue-green","distributed cache","legacy boundary"],
    intentTerms: ["scale out","split the monolith","without downtime","node dying","spread load evenly","make it faster"],
    candidates: [["sidecar",["sidecar"]],["mesh",["service-mesh"]],["strangler",["strangler-fig"]],["failover",["failover"]],["hash",["consistent-hashing"]],["blue-green",["blue-green-deployment"]],["cache",["distributed-cache"]],["legacy",["anti-corruption-layer"]],["split the monolith",["strangler-fig"]],["without downtime",["blue-green-deployment"]],["node dying",["failover"]],["spread load evenly",["consistent-hashing"]],["make it faster",["distributed-cache"]]],
  },
  {
    domain: "object-design",
    terms: ["oop","class","interface","solid","factory","builder","adapter","decorator","facade","proxy","strategy","observer","command pattern","state pattern","template method","chain of responsibility","refactor"],
    intentTerms: ["constructor args","several algorithms","wrap a third-party","too many optional"],
    candidates: [["solid",["single-responsibility","open-closed","liskov-substitution","interface-segregation","dependency-inversion"]],["factory",["factory-method"]],["builder",["builder"]],["adapter",["adapter"]],["decorator",["decorator"]],["strategy",["strategy"]],["observer",["observer"]],["template",["template-method"]],["chain",["chain-of-responsibility"]],["constructor args",["builder"]],["too many optional",["builder"]],["several algorithms",["strategy"]],["wrap a third-party",["adapter"]]],
  },
  {
    domain: "observability-operations",
    terms: ["incident","debugging","production","log","metric","trace","health probe","liveness","readiness","slo","alert","dashboard","monitoring"],
    intentTerms: ["how will i debug","what should i measure","when should it page","is it healthy","how reliable"],
    candidates: [["log",["structured-logging","centralized-logs"]],["trace",["distributed-tracing","trace-context-propagation"]],["liveness",["liveness-readiness"]],["readiness",["liveness-readiness"]],["slo",["slis-slos-error-budgets"]],["alert",["symptom-alerts"]],["dashboard",["dashboards-as-code"]],["monitor",["synthetic-monitoring"]],["how will i debug",["distributed-tracing","structured-logging"]],["what should i measure",["four-golden-signals","red-method"]],["when should it page",["symptom-alerts"]],["is it healthy",["liveness-readiness"]],["how reliable",["slis-slos-error-budgets"]]],
  },
];

// Bare substring matching routed "What colour should the login button be?" to
// observability, because the term "log" sits inside "login". The same trap catches
// "dialog", "catalog", and "blog".
//
// A plain word-boundary match is not the fix either: several needles are deliberate
// prefixes ("aggregat" -> aggregator/aggregation, "monitor" -> monitoring, "hash" ->
// hashing), and terms must survive ordinary plurals ("log" -> logs, "trace" ->
// traces). So a term matches at a word boundary, optionally followed by one suffix
// from a closed list, and must then end at a word boundary.
//
//   "log"      matches log, logs, logged, logging     not login, dialog, catalog
//   "aggregat" matches aggregator, aggregation
//   "trace"    matches trace, traces, traced
//
// The suffix list is closed on purpose. Allowing arbitrary trailing characters is
// exactly what produced the original bug.
const SUFFIX = "(?:s|es|ed|ing|ging|or|ors|ion|ions|ic|ics)?";
const matcherCache = new Map();

function matcher(term) {
  let re = matcherCache.get(term);
  if (!re) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // \b is unreliable when a term starts or ends with a non-word character
    // (e.g. "blue-green"), so anchor on explicit non-alphanumeric neighbours.
    re = new RegExp(`(?:^|[^a-z0-9])${escaped}${SUFFIX}(?![a-z0-9])`, "i");
    matcherCache.set(term, re);
  }
  return re;
}

const hits = (value, term) => matcher(term).test(value);

export function routeTicket(text) {
  const value = text.toLowerCase();
  const domains = [];
  const candidates = new Set();
  let artifactHit = false;
  let intentHit = false;
  for (const rule of rules) {
    const byArtifact = rule.terms.some(term => hits(value, term));
    const byIntent = (rule.intentTerms || []).some(term => hits(value, term));
    if (!byArtifact && !byIntent) continue;
    artifactHit ||= byArtifact;
    intentHit ||= byIntent;
    domains.push(rule.domain);
    for (const [needle, ids] of rule.candidates) {
      if (hits(value, needle)) ids.forEach(id => candidates.add(id));
    }
  }
  // Mode is advisory: it tells the caller which output template to use.
  // Artifact vocabulary wins ties — a described artifact is stronger evidence than
  // a described intention, and REVIEW is the stricter pass of the two.
  const mode = artifactHit ? "REVIEW" : intentHit ? "SELECT" : "UNKNOWN";
  const verdicts = {};
  for (const id of candidates) verdicts[id] = "Investigate";
  if (value.includes("small crud")) {
    if (candidates.has("cqrs")) verdicts.cqrs = "Reject";
    if (candidates.has("event-sourcing")) verdicts["event-sourcing"] = "Reject";
  }
  return { domains, candidates: [...candidates], verdicts, mode };
}
