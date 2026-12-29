# Architecture and engineering decisions

## Local analysis path

```mermaid
flowchart LR
  A["Shopify bulk JSONL"] --> P["Strict parser"]
  B["Shopify available CSV"] --> P
  C["ERP mapped snapshot CSV"] --> P
  D["Fitment CSV"] --> P
  P --> I["Catalog identity indexes"]
  I --> Q["Catalog quality rules"]
  I --> R["Item + location comparison"]
  I --> F["Fitment scope and range checks"]
  Q --> G["Review gate"]
  R --> G
  F --> G
  G --> UI["Dashboard / exception queue"]
  G --> O["CSV issues / JSON review plan"]
```

The browser and CLI share the same pure JavaScript engine. No third-party runtime dependencies, network calls, analytics or localStorage. Browser file reads are isolated to the current session. UI rendering uses text nodes, not injected markup. The browser applies a restrictive content security policy, with inline styles/scripts allowed for the standalone preview. File sizes/row counts are bounded; high-volume data should migrate to a streaming server workflow with reviewable memory and latency budgets.

## Inventory proposal contract

```mermaid
flowchart TD
  A["ERP SKU + mapped location"] --> B{"Unique valid SKU?"}
  B -- No --> H["Hold: identity exception"]
  B -- Yes --> C{"Tracked item + unique matching location?"}
  C -- No --> H
  C -- Yes --> D{"Valid quantity and comparable UTC timestamps?"}
  D -- No --> H
  D -- Yes --> E{"Equal available quantity?"}
  E -- Yes --> M["Matched — no change"]
  E -- No --> P["Review only: expected current, target, delta, timestamps"]
  P --> V["External approval and fresh source reads required"]
```

No endpoint or command applies the plan. A catalog or fitment blocker keeps the overall audit on hold even when comparable inventory proposals are present. The tool does not determine a source of truth automatically; a user provides an agreed ERP target snapshot.

## Proposed production architecture — not implemented

1. Read-only authenticated application scoped to approved merchants, with explicit API-version pinning and credential vault; stream paginated/bulk data and retain source lineage.
2. Authoritative ERP/PIM join keys, signed exports, location mappings and timestamp/quantity semantics. Normalize money and fitment according to merchant-specific schemas.
3. Durable queue/outbox, reviewed change set, atomic optimistic concurrency controls, deduplication and retry policies before any separate write capability. Use current Shopify version-specific inventory mutation contracts, external approvals and least privilege.
4. Sandbox, dry-run and staging validation, then canary release with monitoring, reconciliation and tested rollback.
5. Operate with documented privacy boundaries, retention/erasure requirements, role access, alert triage and service-level objectives. No real service-level claim is made here.
