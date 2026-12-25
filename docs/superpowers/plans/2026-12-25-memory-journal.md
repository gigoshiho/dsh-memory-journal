# 记忆手账 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. This workspace has no Git executable, so each task ends with a reviewable checkpoint and a suite run rather than a commit.

**Goal:** Build a local-first DSH plugin that keeps one impression per session, suggests similar impressions, merges only after an explicit user confirmation in its graphical panel, publishes a catalog, and keeps the assistant's own notes in a separate directory.

**Architecture:** A dependency-free ESM Host plugin owns a JSON journal, markdown catalog, and reflections files. Pure domain functions implement observations, grouping, pending previews, approvals, marks, similarity, and catalog rendering; a serialized atomic store wraps them. The Host exposes four agent tools, a short prompt section, and an authenticated HTTP bridge. A DSH Client module registers a sidebar icon and a keyed main page using React from the host module table.

**Tech Stack:** Node.js ESM, `node:test`, `node:fs/promises`, vanilla React (provided by DSH Web), DSH 0.3.0-rc.4 plugin slots/HTTP bridge.

**Spec:** `docs/specs/2026-12-25-memory-journal-design.md`

## Global Constraints

- Store below `%DSH_HOME%/memory-journal/`; never write into the profile composition or current project workspace at runtime.
- One observation per `sessionId`; reflections are never inputs to similarity, counts, merging, or the catalog.
- No background model calls, no automatic merge, no destructive delete/split/undo in v1.
- Only the authenticated user-facing bridge confirms merges or refreshes. Agent tools can only record, recall, reflect, and propose; no `confirm*` tool.
- A group keeps confirmed source snapshots. Merging a stale group never pulls a newer unconfirmed observation into the new group; refreshing a group preserves its user-confirmed title/summary/tags by default.
- UI uses only `--dsw-alias-*` theme tokens for colour and does not import Harness Client packages.
- Metadata, icon, README, locale files, and all runtime files are included in `files`. No hardcoded secrets.
- `engines.dsh` is `^0.3.0-rc.4`.
- Do not install or enable the plugin until implementation and its tests pass.

## Review Focus

1. A pending preview opened before a source changes must not silently consume the new version; confirmation must fail without changing the journal.
2. A group with a newer unconfirmed source observation must retain its old member snapshot when merged again, and must still be flagged stale afterward.
3. Two rapid mutations (for example mark + preview + confirm) must serialize and never publish a half-written journal; a corrupt journal must be preserved and reported, not replaced.
4. Malformed, oversized, missing, cross-origin, unauthenticated, GET, or replayed bridge requests must fail cleanly; the agent tool surface must contain no approval capability.
5. Empty, very long, tagless, or non-Chinese input must not crash the UI, catalog, similarity, or storage validation.

---

### Task 1: Pure journal domain

**Files:**
- Create: `src/domain.js`
- Create: `src/similarity.js`
- Test: `tests/domain.test.js`, `tests/similarity.test.js`

**Interfaces:**
- Produces from `src/domain.js`:
  - constants `SCHEMA_VERSION`, `MAX_TITLE=120`, `MAX_SUMMARY=2000`, `MAX_TAGS=8`, `MAX_TAG_LEN=24`, `PENDING_TTL_MS=24*60*60*1000`
  - `emptyJournal(now)` → journal
  - `validateJournal(raw)` → validated journal, throws `JournalError` with `.code`
  - `recordObservation(state, {sessionId,title,summary,tags}, now)` → `{state, observation, changed, created}`
  - `listCards(state)` → cards with `id`, `kind`, `title`, `summary`, `tags`, `starred`, `needsReview`, `sourceCount`, `createdAt`, `updatedAt`, `stale`, and for groups `members` with `hasNewer`
  - `createMergeProposal(state, input, now, id)` → `{state, proposal}` where input is `{cardIds,title,summary,tags,reason,createdBy}`
  - `createRefreshProposal(state, {groupCardId,createdBy}, now, id)` → `{state, proposal}`
  - `confirmProposal(state, {proposalId,title,summary,tags}, now, groupId)` → `{state, group, proposal}`; throws `JournalError` codes `PENDING_MISSING`, `PENDING_EXPIRED`, `PENDING_STALE`, `GROUP_MISSING`
  - `rejectProposal(state, proposalId, now)` → state
  - `setCardMark(state, {cardId, mark, value}, now)` → state
  - `dismissSuggestion(state, cardIds, now)` → state
  - `pendingViews(state, now)` → proposals with `valid` and `sources` snapshots
  - `mergeDraft(cards, reason)` → `{title,summary,tags,reason}`
- Produces from `src/similarity.js`:
  - `scoreSimilarity(cardA, cardB)` → number in 0..1
  - `computeSuggestions(cards, dismissed, threshold=0.45, max=6)` → `[{key,cardIds,score,sharedTags}]`
- `src/domain.js` consumes `scoreSimilarity` and `computeSuggestions` for proposal conflict checks/snapshot output.

- [ ] **Step 1: Write failing domain tests** covering: new session card; idempotent re-record; update same session keeps id/card count; merge proposal does not alter groups; confirm merges and preserves every source snapshot; group card excludes member singles; group merge union has no duplicate session; stale group retains old snapshot when merged; refresh uses latest sources while preserving group title/summary/tags unless caller edits; stale pending rejected (group source update and mark); reject/replay rejected; marks; dismiss suggestion; invalid input limits; schema validation rejects unknown version and duplicate members across groups.
- [ ] **Step 2: Run `node --test tests/domain.test.js`; watch it fail because `src/domain.js` is missing.**
- [ ] **Step 3: Implement constants, validation, input normalization, card resolution, proposal fingerprinting, mark/mutation transitions, and error codes.** Fingerprints hash `{card content, members, each member's latest observation updatedAt}` so a newer unconfirmed source invalidates previews while retaining old content.
- [ ] **Step 4: Write failing similarity tests** using Chinese and English sample cards: identical is 1; unrelated is < 0.2; shared tags raise score; missing tags safe; dismissed pair excluded; suggestions disjoint, score sorted, capped; empty strings score 0 without throwing.
- [ ] **Step 5: Run new test, watch it fail; implement normalized CJK bigram + Latin-word cosine and tag bonus (max 0.12), then threshold/disjoint selection.** Run both test files and observe PASS.
- [ ] **Step 6: Checkpoint** by reading changed files and running `node --test tests/domain.test.js tests/similarity.test.js`.

### Task 2: Persistent store, catalog, and reflections

**Files:**
- Create: `src/catalog.js`
- Create: `src/store.js`
- Test: `tests/catalog.test.js`, `tests/store.test.js`

**Interfaces:**
- `src/catalog.js`: `renderCatalog(state, now)` → markdown string; every active card appears once, starred under `## 重点`, other cards under `## #<first-tag>` or `## 未分类`; stale groups carry a visible note; header has card/session/star counts.
- `createJournalStore({rootDir, now?, randomUUID?, threshold?, maxSuggestions?})` → object with async methods:
  - `init()` → snapshot
  - `getSnapshot()` → `{cards,suggestions,pending,counts,threshold,dataDir,updatedAt}`
  - `recordObservation(sessionId,input)` → task-1 result
  - `previewMerge(input)` and `proposeMerge(input)` → `{proposal, valid, sources, note?}`
  - `previewRefresh(groupCardId)` → pending view
  - `confirmProposal(proposalId, edits)` → `{group, snapshot}`
  - `rejectProposal(proposalId)` → snapshot
  - `setMark(cardId,mark,value)` → snapshot
  - `dismissSuggestion(cardIds)` → snapshot
  - `addReflection({sessionId,content})` → note
  - `listReflections()` → notes newest-first
  - `getJournalPath()` → journal path string for docs only
- `JournalError` re-exported from `src/domain.js`. Store errors use `JournalError` codes `JOURNAL_CORRUPT`, `JOURNAL_IO`, `NOTES_CORRUPT`, `NOTES_IO`, `CATALOG_IO`.

- [ ] **Step 1: Write failing catalog tests**: empty catalog; all cards, tags, marks, stale notice, counts; only one card per source set; escaping angle brackets/backticks; tagless card falls in 未分类.
- [ ] **Step 2: Watch `node --test tests/catalog.test.js` fail; implement `renderCatalog`; rerun to PASS.**
- [ ] **Step 3: Write failing store tests** in unique temp dirs (`fs.mkdtemp`): init creates journal/catalog; records persist across a second store instance; corrupt journal keeps exact bytes and throws; concurrent preview + marks serialize and one stale preview is rejected; confirm writes group + history + catalog + consumes pending; restart keeps notes/marks; notes file separate and invalid notes preserved; snapshot has suggestions and counts; an oversized/malformed input is rejected without writing.
- [ ] **Step 4: Watch store tests fail; implement atomic temp-write + rename, journal schema load, serialized async mutation queue, snapshot builders, pending view validity, and separate `reflections/notes.json`.**
- [ ] **Step 5: Run `node --test tests/catalog.test.js tests/store.test.js` and observe PASS.**
- [ ] **Step 6: Checkpoint** with a full-suite run and inspect generated fixture files from a test temp directory by reading their bytes before cleanup.

### Task 3: Host bridge, tools, and prompt

**Files:**
- Create: `src/bridge.js`, `src/tools.js`, `src/prompt.js`, `index.js`
- Test: `tests/bridge.test.js`, `tests/tools.test.js`

**Interfaces:**
- `src/bridge.js`: `createBridgeRoutes(store, {getConnection})` → array of `{kind:'exact',path,handler(req,res)}` for POST endpoints `/api/memory-journal/state`, `/preview-merge`, `/preview-refresh`, `/confirm`, `/reject`, `/mark`, `/dismiss`; request body max 64 KiB; JSON `{ok:true,value}` or `{ok:false,error:{code,message,committed}}`. `authorizeBridgeRequest(req, connection)` implements `connection.admit` plus same-origin/Host and same-site checks; missing connection fails closed. Non-POST returns 405. Unknown actions/paths are not registered.
- `src/tools.js`: `createMemoryTools(store)` → array of 4 raw DSH tool definitions named `memory_record`, `memory_recall`, `memory_reflect`, `memory_propose_merge`, each `{name,description,parameters:raw JSON Schema,output:{schema:{type:'string'},render},isConcurrencySafe,execute(args,exec)}`. `memory_record` rejects agents whose session origin is `subagent` or `side`; rewinds are eligible and instructed to summarize only after the fork. Tool text never claims a merge occurred after a proposal.
- `src/prompt.js`: `MEMORY_PROMPT` constant, concise Chinese/English-neutral behavior guidance.
- `index.js`: `apply(ctx, config)` constructs the store using `process.env.DSH_HOME || path.join(os.homedir(), '.dsh')` plus `memory-journal` (unless a test-only `dataDir` config is supplied), registers tools + prompt inside `ctx.inject(['tools','systemPrompt'],...)`, registers bridge inside `ctx.inject(['webServer','connection'],...)`, and adds every disposer through `ctx.effect`.

- [ ] **Step 1: Write failing tools tests** using a real temp store and call the raw tool `execute`: record twice → one card; recall finds it; reflect writes only notes; propose merge leaves groups empty and returns “尚未合并/awaiting user confirmation” wording; assert exported tool names contain no confirm/approve/merge-execute tool; reject subagent/side origin; allow missing origin and rewind.
- [ ] **Step 2: Watch tools tests fail; implement tools and prompt; run to PASS.**
- [ ] **Step 3: Write failing bridge tests** with real temp store and fake req/res: unauthorized (connection missing/reject), cross-origin, GET, bad JSON, oversized body, preview→confirm success, replay returns pending missing, stale confirm returns 409 + no group, mark/dismiss/reject; check tool list contains no bridge-confirm path. Use a lightweight fake response object whose `writeHead`/`end` capture status/JSON.
- [ ] **Step 4: Watch bridge tests fail; implement routes and guard; run to PASS.**
- [ ] **Step 5: Run full test suite; checkpoint changed files.**

### Task 4: Client panel

**Files:**
- Create: `client.js`
- Test: `tests/client-helpers.test.js` for pure export-independent helper logic kept in `src/ui-helpers.js` if needed
- Create: `src/ui-helpers.js` (only pure filters/labels/sections shared by client via module-loader `require` is not available for relative files, so duplicate small view helpers in client; test those that can be exported? Client is a browser module only; do not import it in Node.) — **Ruling:** to avoid an untestable module boundary, all UI helper logic lives in `client.js` and is verified through the real installed page; Node tests cover only the host APIs the UI calls.

**Interfaces:**
- `window.__ModuleLoader__.load({id:'@local/dsh-memory-journal',factory(require){...}})`.
- Client module `inject: ['slots','locale']`; registers `ctx.locale.register('memory-journal',{zh,en})`, `sidebar.panellist` id `memory-journal` order 40 label thunk, and keyed `main` page `memory-journal`.
- API helper POSTs JSON to relative `api/memory-journal/*` using `document.baseURI`; on `{ok:false}` throws Error with server message.
- Components: `MemoryIcon`, `MemoryPage`, `CatalogView`, `Card`, `SuggestionRow`, `PendingView`, `NotesView`, `ConfirmDialog`; state for tab/search/filter/selection/expanded sources/loading/busy/error/toast. Confirm dialog handles Escape, overlay cancel, focus restore, disabled confirm while busy or invalid, editable title/summary/tags; text explains original summaries remain and only the user's confirm merges.
- Only `--dsw-alias-*` variables for colours; includes loading, empty, error, no-results, busy, success states and `lang`/`dir` friendly text.

- [ ] **Step 1: Check syntax with `node --check client.js` after authoring.**
- [ ] **Step 2: Install only after host tests pass (Task 5); exercise real UI.** — actual install/visual steps live in Task 5; Task 4 completes when file parses and code paths exist.
- [ ] **Step 3: Check client has no imports of Harness Client packages and no literal colour values in CSS except transparent/currentColor.**

### Task 5: Packaging, install, real-browser verification, documentation

**Files:**
- Create: `package.json`, `cordis.patch.yml`, `locale/en.json`, `locale/zh.json`, `icon.svg`, `README.md`, `.gitignore`
- Modify: none outside project except DSH profile via `plugin_manager` install

**Interfaces:**
- Package `@local/dsh-memory-journal` version `0.1.0`, ESM, exports `.`, `./client`, `./locale/*.json`, `./icon`; files include runtime src, tests not required at runtime but can be included only in repo not package? Keep `files` with all runtime assets/docs; tests excluded.
- Patch inserts row id `memory-journal` config `{similarityThreshold: 0.45}`.
- Locale `meta.title`, `meta.description` accurately describe capability and first-version limits in en/zh, no `meta.detail`.

- [ ] **Step 1: Validate `package.json`, `cordis.patch.yml`, locales, SVG (actual bytes decode via browser; SVG well-formed XML), and full `node --test` suite.**
- [ ] **Step 2: Install the bundle with `plugin_manager install_bundle` targeting the absolute project directory; read result; if pending build approvals or warnings, surface them rather than hiding.**
- [ ] **Step 3: Probe live slots with `cordis_inspect` for `sidebar.panellist`/`main` occupants and verify tools list includes the four new tools.**
- [ ] **Step 4: Open the real DSH page in the connected browser; confirm sidebar icon and main page render in light and dark themes, check console for errors, and walk: record via tool → catalog card; mark star; suggestion → review → cancel (no merge); review → confirm (one group, original sources expanded); stale group + new observation → preview confirm rejected; refresh preview/confirm updates group; manual merge; note tab; pending agent proposal needs user confirm. Restore any seeded test data if it is fake; keep only real session impression if appropriate.**
- [ ] **Step 5: Dispatch one fresh reviewer for UI/UX + code review with changed files and live evidence; fix Critical/Important findings with RED→GREEN tests; rerun full suite.**
- [ ] **Step 6: Verify localized plugin detail/icon/metadata in DSH Plugins page; clean up only owned temp files; deliver README and data directory.**

## Execution notes

- Git is unavailable in this environment (`git` not found). Work happens in the new isolated project directory `dsh-memory-journal/`; no commits. Record this ruling in the ledger and final report.
- The design was approved by the user on 2026-12-25. Do not pause for further approvals on implementation details; only stop for irreversible/destructive operations, security-sensitive deviations, installing if the plugin manager reports pending build scripts, or a contradiction in the spec.
