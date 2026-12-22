import { EXAMS, checkDrill } from "./drills";
const part = Number(process.argv[2] ?? 0);
for (const s of EXAMS[Number(process.argv[3] ?? 4) - 1]!.filter((_, i) => i % 3 === part)) {
  const { drill, capture } = await checkDrill(s);
  console.log(drill.accepted ? "ok  " : "NO  ", s.title, drill.truth.join("+"), drill.accepted ? `${capture!.facts.changes.length} changes ${JSON.stringify(capture!.facts.fingerprint)}` : drill.why);
}
process.exit(0);
