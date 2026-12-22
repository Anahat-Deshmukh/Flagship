# Development checklist

Mark items only after verifying them. See [the plan](docs/PLAN.md) for acceptance criteria.

## 1. Foundation

- [x] Inspect workspace and tools, identify reserved work, plan phases and document contributor rules.
- [x] Prepare contracts and evidence template for all five Code0 activities.
- [x] Configure workspaces, TypeScript, formatting, linting, test runners, lockfile and CI.
- [x] Build React entry and Express infrastructure with validated configuration and a cached database connection.
- [x] Verify fresh install, builds, tooling, API health and responsive client locally.

## 2. Management

- [x] Prepare registration, login, account, logout, project and environment operations and routes.
- [x] Code0 1 completed. The candidate supplied a schema and index review. See [the activity record](CODE0_EXPERIENCE.md).
- [x] Review, integrate and verify MongoDB-backed operations including default environments and ownership.
- [x] Implement flag lifecycle, versioned writes, environment configuration and key lifecycle.

## 3. Evaluation

- [x] Define the [typed evaluation and rollout interfaces](backend/src/engine/contracts.ts).
- [x] Code0 2 rollout implementation independently reviewed and integrated. See [session evidence and verification](CODE0_EXPERIENCE.md#2-deterministic-feature-rollout-engine-implementation).
- [x] Verify session-protected single-user previews, consistent percentage validation, precedence and safe fallback.
- [x] Code0 3 reported complete. Review the targeting plan and independently implement and test rule validation and matching.
- [x] Integrate release audit and configuration rollback with the management API.
- [x] Connect attribute rules to the evaluator, then integrate external endpoints and bounded metrics.
- [x] Code0 4 reported complete. Review the security plan, address findings and verify [key isolation](docs/KEY_REVIEW.md).

## 4. Web console

- [x] Landing, account and protected application shell with project and environment switching.
- [x] Flag table, filters, history, edit screens, production confirmation and rollout playground.
- [x] Overview, metrics, audit, keys, developer documentation, settings and responsive navigation.

## 5. SDK and demo

- [x] Server SDK with timeouts and fallbacks, idempotent development seed and restricted storefront.
- [x] Verify theme, checkout, beta and premium changes for synthetic users through actual evaluation.

## 6. Testing and refinement

- [x] Code0 5 reported complete. Review the test plan and independently create and debug the missing suites.
- [x] Independently run all suites, inspect security boundaries and responsive layouts, measure build and fix defects.

## 7. Delivery

- [x] Complete docs, OpenAPI, screenshots, test results and genuine Code0 records.
- [x] Verify deployment configuration, production builds, clean clone and staged files.
- [ ] Only with authorization, push and deploy. Check remote workflows and document observed URLs.
