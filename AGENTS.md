# Flagship contributor guide

Flagship is a Frigga Cloud assessment. Read [the plan](docs/PLAN.md), [checklist](CHECKLIST.md) and [Code0 checkpoints](docs/CODE0.md) before changing code.

## Work in order

- The candidate uses the [Code0 extension](https://marketplace.visualstudio.com/items?itemName=frigga.code0) directly. Stop before each reserved activity. Leave schema design and index review, rollout implementation, targeting validation and debugging, key authentication and isolation review, and test creation and debugging to the candidate at their respective checkpoints.
- After the candidate reports each activity, review their diff, integrate it, verify independently and record only evidence they supply or results you observe. Keep unknown details pending in CODE0_EXPERIENCE.md. Never invent extension output, tests or screenshots.
- Prioritize the boolean flag lifecycle through the real demo over optional features. Keep the checklist and actual results current after each phase. Never serve simulated data as live analytics or production evaluations.

## Boundaries

- Use npm workspaces with Node 24. Run npm ci from the repository root. Use TypeScript, ESM, React/Vite, Express and Mongoose. Keep transport, business logic and persistence separate. Keep the evaluator independent of Express and Mongoose.
- Derive management identity from the session. Enforce owner, project, environment and archive state when accessing records. Evaluation keys can only evaluate in their original environment. Keep raw secrets out of responses except one-time key issuance.
- Check environment configuration before starting. Use only dedicated Flagship databases. Never seed an unrelated database. Run integration and browser tests only against disposable test data. Do not run destructive operations against Atlas.
- Run npm run typecheck, npm run lint, npm run format:check, npm test, npm run test:e2e and npm run build before completion. Report absent suites explicitly. Verify UI changes at desktop and phone widths with keyboard access.
- Review staged changes for secrets before each local commit. Use focused commits. Never push, publish or deploy without explicit user approval. Never ask for credentials in chat.
