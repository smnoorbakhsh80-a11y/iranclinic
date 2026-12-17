// Materialize the legacy import before applying ownership filters. Its identifiers depend on row order.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const vm = require("node:vm");
const { execFileSync } = require("node:child_process");
const root = path.resolve(__dirname, "..");
const source = path.resolve(root, "../../.local/aban-review.json");
const bytes = fs.readFileSync(source);
const payload = JSON.parse(execFileSync("python3", ["-c",
  "import access,auth,json,sys; print(json.dumps(access.filter_snapshot(json.load(open(sys.argv[1])),auth.perms_of('callcenter')),ensure_ascii=False))", source],
  { cwd: root, maxBuffer: 128 * 1024 * 1024 }));
const context = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(root, "js/10-demo-model.js"), "utf8"), context);
const demo = context.createClinicDemo();
context.importAbanWorkflow(demo, payload);
const baseline = { digest: crypto.createHash("sha256").update(bytes).digest("hex"), state: demo.state,
  people: demo.people, sources: demo.sources, surgeryTypes:demo.surgeryTypes, supportOwners:demo.supportOwners,
  insurance:demo.roomChoices["نوع بیمه"], summary:payload.summary };
delete baseline.state.externalSources;
const target = path.join(path.dirname(source), "sales-baseline.json");
const temp = target + "." + process.pid;
fs.writeFileSync(temp, JSON.stringify(baseline), { mode: 0o600, flag:"wx" });
fs.renameSync(temp, target);
