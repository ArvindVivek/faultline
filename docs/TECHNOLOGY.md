# Technology and credits

## Ideas we studied and built ourselves

No agent framework, observability product or outside memory service is used. These are the ideas behind the design
and where our version lives.

| Idea | Where it comes from | Our version |
| --- | --- | --- |
| A repeatable simulated world for finding failures | Deterministic simulation testing, known from FoundationDB | `core/sim`, `core/shop` |
| Changing one thing at a time to find a cause | Delta debugging (Zeller) and controlled experiments | `core/lab`, `core/verdict.ts` |
| Investigators following separate leads in parallel | [Resolve AI](https://resolve.ai/blog/Failures-That-Led-to-2x-Agent-Accuracy-Improvement), [AWS DevOps Agent](https://aws.amazon.com/blogs/devops/how-aws-devops-agent-uses-multi-agent-reasoning-to-find-root-causes/) | Three investigators, but theories are run instead of debated |
| One lead with helpers that keep small contexts | [Anthropic's multi-agent research system](https://www.anthropic.com/engineering/multi-agent-research-system) | `core/engine/engine.ts` |
| Choosing between answers by running them | [CodeMonkeys](https://arxiv.org/abs/2501.14723), [S*](https://arxiv.org/abs/2502.14382) | One rebuilt outage per theory |
| Steps that survive a crash | Durable execution, as in Temporal, DBOS and Restate | `core/engine/journal.ts` |
| Trusting text by where it came from | CaMeL, Google DeepMind | `core/engine/gate.ts` |
| Advice that grows from mistakes | [ACE](https://arxiv.org/abs/2510.04618), [ReasoningBank](https://arxiv.org/abs/2509.25140) | The Coach in `scripts/arena.ts` |
| Keeping a change only if it holds up | [Falsification-gated evolution](https://arxiv.org/abs/2611.14326), [Darwin Gödel Machine](https://arxiv.org/abs/2505.22954) | "Fixed some, broke none" or it is rejected |
| Serving a new version to a few users first | Canary releases, common in industry | Two versions of the services side by side in `shop/world.ts` |

## Software we use

| Software | License | Used for |
| --- | --- | --- |
| Next.js, React | MIT | Website and API |
| [PGlite](https://pglite.dev) (Postgres in WebAssembly) | Apache 2.0 | The shop's database and every copy |
| three.js | MIT | The 3D shop on the landing page, modeled in code |
| Bricolage Grotesque, Inter, JetBrains Mono (Google Fonts) | OFL | Type |
| Tailwind CSS | MIT | Styling |
| lucide-react | ISC | Icons |
| zod | MIT | Checking every agent answer |
| @anthropic-ai/sdk | Apache 2.0 | Calling Claude |
| @supabase/supabase-js | MIT | Saved answers and the budget |
| esbuild, Vitest, Playwright, tsx, ESLint | MIT or Apache 2.0 | Building and testing |

## Models

Claude Haiku 5.5 reads evidence. Claude Opus 5.6 forms theories. One line in `src/agents/contracts.ts` decides which
role uses which. Built with help from Claude Code.
