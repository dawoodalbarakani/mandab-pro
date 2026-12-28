# MANDAB Pro — Enterprise Fixed Assets Architecture Blueprint

**Status:** Target architecture and delivery contract (living document)  
**Scope:** Independent enterprise fixed-assets platform; not an Oracle code, schema, or UI clone.  
**Current implementation baseline:** Next.js application, TypeScript domain types, SQLite persistence, action-oriented API, role-based access, asset/custody/inventory modules, and initial accounting/depreciation capabilities.

## 1. Product charter

MANDAB Pro will be an independent, auditable fixed-assets subledger and operational asset platform for hospitals and other asset-intensive organizations. It must manage the asset lifecycle from capital request and acquisition through capitalization, in-service use, depreciation, transfer, impairment/revaluation, disposal, and retained-history reporting.

The product must provide:
- A reliable asset register with one stable identity per physical or pooled asset.
- Multiple legal entities, branches, departments, locations, currencies, and accounting books.
- Financial and tax depreciation books with independently configurable policies.
- Controlled subledger-to-general-ledger posting with source traceability and reconciliation.
- Physical custody, maintenance, stock/inventory integration, and audit support.
- Arabic/English UX (RTL/LTR), responsive web, and API-first mobile support.
- Security, segregation of duties, period close, approvals, and immutable evidence.

**Non-goals for the first enterprise release:** payroll, procurement suite replacement, full general ledger replacement, patient records, and automatic tax/legal conclusions. Integrations should connect to those systems rather than duplicate them.

## 2. Requirements catalogue

### 2.1 Organization and foundation
- Support organization/legal entity, branch, department, cost center, project, location hierarchy, and inter-entity boundaries.
- Support configurable fiscal calendars, accounting periods, functional/reporting currencies, and exchange-rate sources.
- Support multiple asset books per entity (for example corporate, tax, and management books).
- Every business record has an immutable ID, created/updated metadata, version/concurrency token, and lifecycle status.
- Import/export must provide validation preview, row-level errors, idempotent import keys, and a durable import batch.

### 2.2 Asset master and capitalization
- Capture asset number, description, class/category, serial/tag, manufacturer/model, acquisition source, supplier reference, invoice/PO/receipt references, acquisition date, in-service date, cost, currency, ownership, location, custodian, and supporting documents.
- Support individual assets, component assets, parent/child hierarchies, grouped assets, and construction-in-progress (CIP).
- Separate physical status from financial status; e.g. operational, under maintenance, held, disposed versus not-yet-capitalized, in-service, fully depreciated.
- Enforce capitalization thresholds and class defaults as policy, not hard-coded assumptions.
- Prevent edits to posted financial facts; use controlled adjustment/reclassification events with approval and accounting impact.
- Preserve historical attributes and effective-dated assignments.

### 2.3 Lifecycle transactions
- Acquisition/capitalization; CIP additions and capitalization; transfers; category/class reclassification; componentization; cost adjustment; useful-life/residual-value/method change; impairment; revaluation where policy permits; retirement/disposal/scrap; reversal/correction.
- Each transaction must have effective date, accounting date, reason code, source document(s), preparer, approver, status, and generated accounting impact.
- Validate asset state transitions and prevent duplicate or conflicting open transactions.
- Disposal calculates proceeds, net book value, accumulated depreciation release, and gain/loss using the applicable book and currency.
- Transfer updates organizational responsibility/location and, where applicable, accounting dimensions without erasing prior assignments.

### 2.4 Depreciation and accounting
- Independent depreciation configuration and balances per asset book.
- Methods: straight-line and declining-balance in the first release; units-of-production and sum-of-years-digits only after requirements and evidence are agreed.
- Configure convention (full month, half month, mid-month, exact daily), frequency, calendar, start rule, rounding precision, residual floor, and treatment of fully depreciated assets.
- Support prospective and retrospective changes only through explicit policy-controlled adjustment workflows.
- Calculate period expense, accumulated depreciation, net book value, and remaining life deterministically.
- Preview, validate, calculate, approve, post, reverse, and rerun safely with idempotency.
- Generate balanced journals and reconcile subledger totals to GL by book, period, account, currency, entity, and dimension.
- No posting to closed periods; reopening requires privileged approval and audit trail.

### 2.5 Operations, documents, and controls
- Custody assignment/acknowledgement/return; maintenance/work orders; physical inventory; QR/barcode scanning; insurance/warranty; asset document vault.
- Document types, MIME signature validation, size limits, malware scanning integration point, access control, retention, and checksum.
- Maker-checker approval matrix, delegated authority, conflict-of-interest controls, and segregation of duties.
- Immutable audit events for security-sensitive and financially relevant actions.
- Dashboards for additions, disposals, depreciation, assets by class/location/status, overdue custody, reconciliation exceptions, and close readiness.

### 2.6 Reporting
- Asset register as-of date; additions/disposals/transfer roll-forward; gross cost and accumulated depreciation; NBV; depreciation forecast; CIP aging; fully depreciated assets still in service; idle/under-maintenance assets; gain/loss on disposal; GL reconciliation; audit history.
- Every report states entity, book, currency, period/as-of date, filters, and generation timestamp.
- Reports must be reproducible from posted events and effective-dated facts.

## 3. Domain architecture

Use a **modular monolith first**, with explicit bounded contexts and stable application-service boundaries. This is safer and more economical than premature microservices while allowing later extraction.

| Bounded context | Owns | Key invariants |
|---|---|---|
| Organization & Identity | entities, branches, departments, locations, users, roles | tenant/entity isolation; least privilege |
| Asset Registry | asset identity, class, component tree, physical attributes | immutable identity; no destructive history loss |
| Acquisition & CIP | source references, capitalization, CIP | capitalization exactly once per source allocation |
| Asset Lifecycle | transfers, reclassifications, adjustments, impairment, disposal | valid state transitions; approved effective-dated events |
| Depreciation | books, methods, conventions, schedules, runs | deterministic, idempotent, never below residual |
| Accounting Bridge | journal batches, mappings, posting acknowledgements, reversals | balanced journals; unique source key; period controls |
| Documents & Evidence | metadata, blobs, checksums, retention | authorization on every read/write |
| Custody & Maintenance | assignments, acknowledgements, work orders | one active custody assignment per asset |
| Audit & Compliance | append-only audit, approvals, close evidence | attributable and tamper-evident history |
| Reporting & Reconciliation | snapshots, roll-forwards, exception queues | totals reconcile to source subledgers |

### 3.1 Dependency direction
UI/API -> application commands/queries -> domain services -> repositories.  
Domain services must not import Next.js request/response types. Accounting integration is an adapter behind an interface. Cross-context writes are coordinated by application transactions and an outbox, not direct UI-to-table mutations.

### 3.2 Key domain aggregates
- **Asset**: identity, classification, physical state, effective-dated dimensions, component relationships.
- **AssetBookBalance**: book-specific cost, basis, residual, useful life, method, accumulated depreciation, NBV, in-service date.
- **LifecycleTransaction**: approved business event and its immutable source evidence.
- **DepreciationRun**: book + period + calculation version + input snapshot + lines + journal batch.
- **JournalBatch**: source context/key, balanced lines, posting state, external acknowledgement.
- **AccountingPeriod**: entity/book/period state and close/reopen evidence.

## 4. Target data model

The following is a logical schema, not a claim that all tables currently exist. Use normalized relational tables, foreign keys, unique constraints, check constraints, and effective dates. Store money as integer minor units or fixed-precision decimal representation; do not use binary floating point for financial postings.

### 4.1 Tenant and organization
- `organizations(id, code, name, status)`
- `legal_entities(id, organization_id, code, base_currency, fiscal_calendar_id, status)`
- `branches(id, legal_entity_id, code, name)`
- `departments(id, legal_entity_id, branch_id, code, name)`
- `cost_centers(id, legal_entity_id, code, name, active_from, active_to)`
- `locations(id, legal_entity_id, parent_id, code, type, name)`
- `accounting_books(id, legal_entity_id, code, book_type, functional_currency, calendar_id, status)`
- `accounting_periods(id, book_id, period_code, start_date, end_date, status, closed_at, closed_by, reopened_at, reopened_by)`

### 4.2 Asset master and source documents
- `asset_classes(id, legal_entity_id, code, parent_id, capitalization_threshold, default_method, default_life_months, default_residual_rule)`
- `assets(id, legal_entity_id, asset_number, class_id, description, serial_number, tag_number, acquisition_date, in_service_date, physical_status, financial_status, parent_asset_id, version)`
- `asset_dimensions(asset_id, effective_from, effective_to, branch_id, department_id, cost_center_id, location_id, custodian_id)`
- `asset_components(id, parent_asset_id, component_asset_id, component_type, effective_from, effective_to)`
- `source_documents(id, legal_entity_id, source_type, source_number, source_date, supplier_id, currency, total_amount, status, external_reference)`
- `source_document_lines(id, document_id, line_number, description, quantity, unit_cost, amount, asset_id, cip_id, allocation_key)`
- `document_attachments(id, owner_type, owner_id, file_name, mime_type, size_bytes, checksum, storage_key, uploaded_by, uploaded_at)`

### 4.3 Books and depreciation
- `asset_book_settings(id, asset_id, book_id, cost_basis, depreciable_basis, residual_value, useful_life_months, method, convention, frequency, start_date, status)`
- `asset_book_balances(asset_id, book_id, gross_cost, accumulated_depreciation, impairment_balance, revaluation_reserve, net_book_value, last_posted_period, version)`
- `depreciation_policies(id, book_id, class_id, method, convention, frequency, rounding_mode, effective_from, effective_to)`
- `depreciation_schedules(id, asset_id, book_id, period_code, opening_nbv, depreciation_amount, closing_accumulated, closing_nbv, calculation_version)`
- `depreciation_runs(id, book_id, period_code, run_number, status, input_hash, total_amount, journal_batch_id, created_by, approved_by, posted_at)`
- `depreciation_run_lines(id, run_id, asset_id, opening_nbv, depreciable_amount, depreciation_amount, closing_accumulated, closing_nbv, method, explanation)`

### 4.4 Lifecycle and accounting
- `asset_transactions(id, asset_id, book_id, transaction_type, effective_date, accounting_date, source_document_id, status, reason_code, payload_version, created_by, approved_by)`
- `asset_transaction_lines(id, transaction_id, component, debit_amount, credit_amount, dimension_snapshot)`
- `journal_batches(id, legal_entity_id, book_id, source_type, source_id, idempotency_key, accounting_date, status, total_debit, total_credit, external_reference)`
- `journal_lines(id, batch_id, line_number, account_id, debit_minor, credit_minor, currency_code, functional_amount_minor, branch_id, department_id, cost_center_id, asset_id)`
- `account_mappings(id, book_id, class_id, transaction_type, account_role, account_id, effective_from, effective_to)`
- `gl_posting_outbox(id, journal_batch_id, destination, payload, status, attempts, next_attempt_at, acknowledged_at, response_digest)`
- `accounting_reconciliations(id, book_id, period_code, subledger_totals, gl_totals, variance_totals, status, prepared_by, approved_by)`

### 4.5 Governance and operations
- `approval_policies(id, entity_id, transaction_type, threshold, currency, required_role, sequence)`
- `approval_requests(id, aggregate_type, aggregate_id, status, current_step, submitted_by, completed_at)`
- `approval_decisions(id, request_id, step, decision, actor_id, reason, decided_at)`
- `audit_events(id, entity_id, actor_id, action, aggregate_type, aggregate_id, before_hash, after_hash, correlation_id, occurred_at)`
- `custody_assignments(id, asset_id, assignee_type, assignee_id, assigned_at, acknowledged_at, returned_at, status)`
- `maintenance_orders(id, asset_id, work_type, status, opened_at, completed_at, cost_minor, source_document_id)`
- `import_batches(id, entity_id, source_name, idempotency_key, status, totals, created_by)`

**Schema rules:** financial transaction rows are append-only after posting; corrections are reversals/adjustments. Add unique keys for asset number per legal entity, tag/serial where policy requires, (asset, book), (book, period, run number), and journal source idempotency. Add foreign keys and restrictive deletes for records with financial/audit history. Use migrations with forward/backward strategy and explicit data backfills.

## 5. Depreciation engine specification

### 5.1 Inputs and outputs
Inputs: asset/book basis, capitalized cost, residual value, in-service date, useful life, method, convention, frequency, calendar, period boundaries, prior posted balance, and approved prospective changes.  
Outputs: per-period expense, accumulated depreciation, closing NBV, remaining life, calculation explanation, and journal-ready totals.

### 5.2 Core invariants
1. Depreciable basis = max(0, cost basis - residual value), adjusted only by approved capital additions/impairments/revaluations per policy.
2. Depreciation amount is non-negative and cannot reduce NBV below residual value.
3. Sum of posted depreciation lines equals the posted run total at currency precision.
4. A posted run is immutable and unique for book/period/run policy; rerun requires reversal or explicit replacement workflow.
5. Calculation uses decimal arithmetic and deterministic rounding; rounding residual is allocated predictably, usually in final eligible period.
6. Assets not yet in service, disposed before period, held from depreciation, or fully depreciated are treated according to explicit policy and produce explainable zero/partial lines.
7. Changes to method/life/residual are effective-dated and never silently rewrite prior posted periods.

### 5.3 Initial algorithms
- **Straight-line:** period charge is depreciable basis divided by eligible life periods, prorated by the configured convention; cap at remaining depreciable amount.
- **Declining balance:** rate is policy-defined (or derived from life and factor); apply rate to opening NBV, cap at remaining depreciable amount, and optionally switch to straight-line when it yields a higher compliant charge if policy enables it.
- **Conventions:** implement as a separate date-eligibility/proration strategy, not branches embedded in the method formula.
- **Rounding:** calculate at high decimal precision; round only at the posting boundary using currency minor units and a documented residual allocation strategy.

### 5.4 Run lifecycle
Draft -> Validated -> Calculated -> Submitted -> Approved -> Posted.  
Rejected/failed runs remain inspectable. Posted -> Reversed only via linked reversing journal and balance restoration. Every run stores calculation engine version, policy version, input hash, and line-level explanation so it can be reproduced.

### 5.5 Required tests
Golden tests for straight-line and declining-balance; leap year and month boundary; mid-period acquisition/disposal; residual floor; zero/negative/invalid life; precision and final-period rounding; policy change; multiple books; closed period; duplicate run; concurrent posting; reversal; journal imbalance; deterministic replay.

## 6. Accounting integration contract

- Treat MANDAB as a fixed-assets subledger, not the general ledger.
- Map class and transaction roles to GL accounts: asset cost, accumulated depreciation, depreciation expense, impairment, revaluation reserve, disposal proceeds/clearing, gain, and loss.
- Build a balanced journal batch inside the same database transaction as subledger posting, with a unique idempotency key derived from source aggregate + version + book.
- Persist an outbox event in that transaction. An adapter sends the batch to an external GL (REST/API, file, or message transport); retries are safe and never create duplicate journals.
- Capture external journal ID, accepted/rejected response, payload digest, timestamp, and correlation ID.
- Support synchronous local posting for deployments where MANDAB owns the GL, but keep the same journal-batch contract.
- Reconcile by book/period/account/currency/dimensions. Differences become owned exceptions with assigned resolver and evidence.
- Period close checklist: all depreciation posted, all lifecycle transactions approved/posted, outbox drained or exceptions accepted, subledger-to-GL reconciled, no unresolved material variances, approval recorded.

## 7. Security, privacy, and operational controls

- Tenant/legal-entity and department isolation enforced server-side on every query and command; UI filtering is not authorization.
- RBAC plus attribute-based checks (entity, branch, department, asset ownership, transaction amount, book).
- Secure sessions: HttpOnly, Secure, SameSite cookies; CSRF protection for state-changing requests; login throttling; password hashing; session revocation; no role from request body/query.
- Maker-checker: creator cannot approve own high-risk transaction; privileged role separation for period reopen, disposal, and account mapping.
- Append-only audit event stream with actor, timestamp, reason, correlation ID, and before/after hashes. Audit integrity must be externally anchored or signed for high assurance.
- Encrypt transport and backups; secrets via environment/secret manager; rotate credentials; never commit real hospital data.
- File upload: authorization before reading/storing; allowlist plus signature validation; size limits; malware scanning integration; safe storage outside public web root; checksum and retention.
- Rate limits, input bounds, output encoding, dependency scanning, security headers, backup restore drills, disaster recovery RPO/RTO, and incident runbooks.
- Observability: structured logs, metrics, traces, correlation IDs, redaction, alerting for failed posting, unusual privilege use, and reconciliation variance.

## 8. Architecture evolution and technology decisions

### Current repository reality
The inspected repository is a Next.js 15 / React 19 / TypeScript application with SQLite persistence, a consolidated action API, typed domain structures, RBAC/auth helpers, and regression scripts. It already contains assets, custody, inventory, accounting books, journal entries, depreciation runs, and period controls. Current journal headers do not yet persist a first-class source type/source ID; journal lines can reference an asset. Current implementation should be hardened incrementally rather than replaced wholesale.

### Target evolution
1. Keep a modular monolith and existing UX while extracting domain services and repository interfaces.
2. Introduce versioned SQL migrations and financial decimal/minor-unit strategy before expanding financial functionality.
3. Use PostgreSQL for multi-tenant/concurrent enterprise deployment when SQLite's single-writer model becomes a bottleneck; keep SQLite for local/demo/test only if the repository's deployment constraints allow it.
4. Introduce an outbox and adapter contract before enabling external GL posting.
5. Extract services only when scale, isolation, or ownership demonstrates a real need.
6. Add API versioning and OpenAPI contract tests for mobile and third-party integrations.

### Architecture decisions requiring explicit product sign-off
- Legal-entity/tenant model and whether a customer can operate multiple legal entities.
- Accounting basis and jurisdiction-specific conventions.
- Supported depreciation methods and conventions for first GAAP/tax release.
- Monetary storage strategy and migration plan from existing REAL columns.
- Source-document ownership and external procurement/ERP integration patterns.
- Data residency, retention, RPO/RTO, and deployment model.

## 9. Delivery roadmap and exit gates

| Phase | Deliverable | Exit gate |
|---|---|---|
| 0. Baseline & controls | repository inventory, threat model, domain glossary, migrations policy, CI baseline | green CI; known gaps tracked |
| 1. Domain foundation | entity/book/period model, repository/service boundaries, audit and approvals | isolation + migration + audit tests |
| 2. Asset master | classes, components, effective-dated dimensions, source docs, import | duplicate and history invariants |
| 3. Depreciation engine | decimal calculator, policies, schedules, multi-book runs | golden/property tests and reproducibility |
| 4. Lifecycle accounting | capitalization, CIP, transfer, reclass, impairment, disposal | balanced journals, approval, idempotency |
| 5. GL bridge | mappings, journal batches, outbox, acknowledgements, reconciliation | retry/idempotency and reconciliation tests |
| 6. Operations | custody, maintenance, physical audit, document vault | authorization and lifecycle E2E tests |
| 7. Reporting | register, roll-forward, forecast, close dashboard | independent report-to-ledger reconciliation |
| 8. Enterprise hardening | load, security, backup/restore, DR, observability | security review, restore drill, UAT |
| 9. Release | controlled pilot, migration rehearsal, training, production runbooks | signed acceptance; explicit release approval |

### Engineering execution policy
- Deliver each phase as a small, reviewable pull request with a stated scope and rollback plan.
- Follow test-first for behavior changes; regression tests must fail for the defect before the fix where practical.
- Require lint, type-check, production build, security regression, inventory/accounting integrity, migration checks, and relevant domain tests in CI.
- Do not merge or deploy without explicit authorization.
- Never claim tests ran locally unless they actually did; cite CI run IDs and commit SHAs for remote validation.
- Preserve backwards compatibility through expand/migrate/contract database changes.

## 10. Repository gap register (initial inspection)

| Area | Observed baseline | Next engineering requirement |
|---|---|---|
| Asset operations | assets, custody, documents, maintenance present | lifecycle aggregate and controlled financial transactions |
| Accounting | books, journal headers/lines, manual journal and depreciation posting present | source traceability, account mappings, outbox, reconciliation |
| Depreciation | run and line tables plus basic methods present | decimal engine, conventions, deterministic schedules, multi-book golden tests |
| Period control | close/reopen control and posting guards being added in PR #4 | close checklist, reopen approval, audit evidence |
| Security | session auth, RBAC, department scope and regression tests | comprehensive entity isolation, CSRF review, maker-checker, upload scope |
| Persistence | SQLite schema initialized in application code | versioned migrations, financial numeric migration, concurrency strategy |
| Delivery | GitHub Actions CI and regression scripts | migration tests, domain unit tests, integration contract tests, release gates |

This blueprint is a target contract. Implementations must be reconciled with the live schema and tests at each phase; do not create a second parallel data model without a migration plan.
