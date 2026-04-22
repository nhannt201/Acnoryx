# Acnoryx

Minimal autopilot-first Electron workspace for multi-agent execution, browser debugging, and compact session-driven orchestration.

## What Changed

The app now runs around a new hub-and-spoke architecture instead of the old monolithic chat flow.

- `Human Supervisor` is the top-level coordinator.
- `4 main profiles` deliberate first and require a `3/4` consensus before execution.
- `Worker roles` are reused by function instead of spawning an unbounded recursive tree.
- `Model capability validation` and `context budget decisions` run before execution.
- `Session storage` now writes each chat session into its own root directory with separated history, memory, plans, todos, runs, browser state, and artifacts.
- `Browser tooling` now includes a Playwright automation bridge in the main process and a visible browser panel in the renderer.
- `UI` moved toward a compact text-first workspace with a mini sidebar, step stream, browser panel, terminal panel, and a small overview card for Human + profiles + consensus.
- `Autopilot controls` now expose pause, resume, and stop from the workbench header instead of asking for intermediate confirmation.

## New Core Structure

The refactor introduces these new source areas:

- `src/shared`
  - shared contracts, model registry, tool metadata
- `src/main/services`
  - session store and Playwright browser service
- `src/main/registerModernHandlers.ts`
  - IPC layer for sessions, imports, browser, and system dialogs
- `src/renderer/src/core`
  - local renderer state, localization helpers, and autopilot orchestration logic
  - `orchestrator/contextPack.ts`, `stateMachine.ts`, `toolRouter.ts`, `workerPool.ts`
    - bounded execution hub pieces for context packing, transitions, delegation-safe worker reuse, and role-aware tool routing
- `src/renderer/src/ui/workbench`
  - the new compact workspace shell and panels

The repo now runs only through the new workbench shell and modern `window.acnoryx.*` IPC surface. The legacy renderer/runtime path has been removed.

## Orchestration Flow

The new runtime follows this bounded pipeline:

1. User sends a request.
2. Human creates a case.
3. Capability Guard validates model support and context budget.
4. The 4 profiles assess the direction.
5. Consensus Manager checks the `3/4` threshold.
6. Planner creates the active plan and todos.
7. Browser/File workers execute narrow tasks when needed.
8. Verification Agent checks coverage and completion.
9. Summarizer prepares the final user-facing synthesis.

Execution state is also persisted per run:

- each streamed step is written into `.acnoryx/runs/<run-id>/steps`
- tool-facing step summaries are mirrored into `.acnoryx/runs/<run-id>/tool-logs`
- Human, profiles, and reusable workers write local state into `.acnoryx/memory/agents/*.json`

Important design rules:

- no free recursive multi-agent spawning
- bounded delegation only
- role-based tool scope
- composite behavior preferred over excessive low-level chaining
- strong context compression for small-model mode

## Browser Tooling

The browser layer now uses a sync bridge:

- Playwright runs in the Electron main process.
- Browser state is mirrored to the renderer browser panel through persisted tab state and a live Electron browser host.
- The visible panel tracks the same tab/page the browser worker is operating on instead of creating a separate browsing session.
- Users can pick DOM elements directly in the visible browser panel.
- Element picks save selector metadata, URL, attributes, bounding box, and a screenshot path into the current session.
- Screenshots and attached page bundles are stored as session artifacts.

This is implemented with:

- `src/main/services/browserService.ts`
- `src/main/registerModernHandlers.ts`
- `src/renderer/src/ui/workbench/WorkspaceApp.tsx`

## Session Workspace Format

Each chat session now gets its own root:

```text
~/.acnoryx/<session-uuid>/
  workspace/
    imports/
      attachments/
      folders/
      extracted/
      working-copies/
      previews/
  .acnoryx/
    session.json
    settings.snapshot.json
    history/
    memory/
      shared/
      agents/
    plans/
      active-plan.json
      revisions/
    todos/
      active-todos.json
      todo-events.jsonl
    runs/
      <run-id>/
        run.json
        steps/
        tool-logs/
    browser/
      tabs.json
      current-page.json
      element-picks/
    artifacts/
      screenshots/
      exports/
      generated/
    imports/
      attachments.json
      folders.json
      manifests/
      tree-index/
      retrieval-cache/
    context/
      budget.json
      packing-decisions.json
    app/
      ui-state.json
      layout.json
```

Key storage rules:

- history is stored one message per file
- shared memory is separate from raw history
- folder imports are indexed instead of dumped into prompt context
- runs keep the execution timeline separate from user chat

## Model Capability Policy

The new registry in `src/shared/modelRegistry.ts` is the source of truth for:

- minimum supported context window
- small-model constrained mode
- tool / vision / file support
- attachment delivery strategy
- context compression state

Models under `4096` tokens are treated as unsupported for the new autopilot architecture.

## Build

```bash
yarn build
```
