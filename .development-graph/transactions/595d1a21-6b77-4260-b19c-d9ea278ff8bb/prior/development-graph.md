<!-- development-graph-sha256: 57f3ab83fa6572f1c3636413ffd8c021578a9b78b5b55c3a36d6d599cea8062f -->
<!-- Generated from canonical JSON. Do not edit by hand. -->
# Research agent: product delivery

Coordinate and verify research agent: product delivery for the flue-research-agent project.

## Graph metadata

| Field | Value |
|---|---|
| Graph ID | `product-delivery` |
| Graph version | `1` |
| Schema version | `1` |
| Status | `draft` |
| Project | flue-research-agent |
| Project root | `.` |
| Context version | `local:product-conversation-2026-12-10` |
| Templates | specification-to-delivery |
| Entry nodes | capture-project-context |
| Terminal nodes | finish |
| Canonical checksum | `57f3ab83fa6572f1c3636413ffd8c021578a9b78b5b55c3a36d6d599cea8062f` |

## Flow

```mermaid
flowchart TD
    n_capture_project_context[["Capture Project Context\\n(operation / planned)"]]
    n_define_product_and_scope["Define Product And Scope\\n(work / planned)"]
    n_define_constraints_and_risks["Define Constraints And Risks\\n(work / planned)"]
    n_define_architecture_and_interfaces["Define Architecture And Interfaces\\n(work / planned)"]
    n_define_acceptance_contract["Define Acceptance Contract\\n(work / planned)"]
    n_inventory_open_decisions["Inventory Open Decisions\\n(work / planned)"]
    n_verify_specification_set(["Verify Specification Set\\n(verification / planned)"])
    n_approve_specification{{"Approve Specification\\n(human_gate / planned)"}}
    n_implement["Implement\\n(work / planned)"]
    n_verify_delivery(["Verify Delivery\\n(verification / planned)"])
    n_finish["Finish\\n(work / planned)"]
    n_capture_project_context -- "consumes" --> n_define_product_and_scope
    n_capture_project_context -- "consumes" --> n_define_constraints_and_risks
    n_define_product_and_scope -- "consumes" --> n_define_architecture_and_interfaces
    n_define_constraints_and_risks -- "consumes" --> n_define_architecture_and_interfaces
    n_define_product_and_scope -- "consumes" --> n_define_acceptance_contract
    n_define_constraints_and_risks -- "consumes" --> n_define_acceptance_contract
    n_define_architecture_and_interfaces -- "consumes" --> n_inventory_open_decisions
    n_define_acceptance_contract -- "consumes" --> n_inventory_open_decisions
    n_define_product_and_scope -- "consumes" --> n_verify_specification_set
    n_define_constraints_and_risks -- "consumes" --> n_verify_specification_set
    n_define_architecture_and_interfaces -- "consumes" --> n_verify_specification_set
    n_define_acceptance_contract -- "consumes" --> n_verify_specification_set
    n_inventory_open_decisions -- "consumes" --> n_verify_specification_set
    n_verify_specification_set -- "consumes" --> n_approve_specification
    n_approve_specification -- "consumes" --> n_implement
    n_define_product_and_scope -- "consumes" --> n_implement
    n_define_constraints_and_risks -- "consumes" --> n_implement
    n_define_architecture_and_interfaces -- "consumes" --> n_implement
    n_define_acceptance_contract -- "consumes" --> n_implement
    n_inventory_open_decisions -- "consumes" --> n_implement
    n_implement -- "consumes" --> n_verify_delivery
    n_verify_delivery -- "consumes" --> n_finish
    n_approve_specification -- "approves" --> n_implement
    n_verify_specification_set -. "feedback <= 2" .-> n_inventory_open_decisions
    n_verify_delivery -. "feedback <= 2" .-> n_implement
```

## Nodes

| ID | Type | State | Executor | Goal | Outputs |
|---|---|---|---|---|---|
| `capture-project-context` | `operation` | `planned` | agent: agent adapter | Produce accepted, reviewable evidence for capture project context. | artifact:project-context |
| `define-product-and-scope` | `work` | `planned` | agent: agent adapter | Produce accepted, reviewable evidence for define product and scope. | doc/product-spec.md |
| `define-constraints-and-risks` | `work` | `planned` | agent: agent adapter | Produce accepted, reviewable evidence for define constraints and risks. | doc/constraints-and-risks.md |
| `define-architecture-and-interfaces` | `work` | `planned` | agent: agent adapter | Produce accepted, reviewable evidence for define architecture and interfaces. | doc/architecture-spec.md |
| `define-acceptance-contract` | `work` | `planned` | agent: agent adapter | Produce accepted, reviewable evidence for define acceptance contract. | doc/acceptance-spec.md |
| `inventory-open-decisions` | `work` | `planned` | agent: agent adapter | Produce accepted, reviewable evidence for inventory open decisions. | doc/open-questions.md |
| `verify-specification-set` | `verification` | `planned` | agent: agent adapter | Produce accepted, reviewable evidence for verify specification set. | artifact:specification-verification |
| `approve-specification` | `human_gate` | `planned` | human: human adapter | Produce accepted, reviewable evidence for approve specification. | artifact:specification-approval |
| `implement` | `work` | `planned` | agent: agent adapter | Produce accepted, reviewable evidence for implement. | artifact:implementation |
| `verify-delivery` | `verification` | `planned` | agent: agent adapter | Produce accepted, reviewable evidence for verify delivery. | artifact:delivery-verification |
| `finish` | `work` | `planned` | agent: agent adapter | Produce accepted, reviewable evidence for finish. | artifact:delivery-record |

## Edges

| ID | From | Type | To | Condition | Artifacts | Bound / exit |
|---|---|---|---|---|---|---|
| `capture-project-context-to-define-product-and-scope` | `capture-project-context` | `consumes` | `define-product-and-scope` | Upstream acceptance evidence is current and verified. | artifact:project-context | — |
| `capture-project-context-to-define-constraints-and-risks` | `capture-project-context` | `consumes` | `define-constraints-and-risks` | Upstream acceptance evidence is current and verified. | artifact:project-context | — |
| `define-product-and-scope-to-define-architecture-and-interfaces` | `define-product-and-scope` | `consumes` | `define-architecture-and-interfaces` | Upstream acceptance evidence is current and verified. | doc/product-spec.md | — |
| `define-constraints-and-risks-to-define-architecture-and-interfaces` | `define-constraints-and-risks` | `consumes` | `define-architecture-and-interfaces` | Upstream acceptance evidence is current and verified. | doc/constraints-and-risks.md | — |
| `define-product-and-scope-to-define-acceptance-contract` | `define-product-and-scope` | `consumes` | `define-acceptance-contract` | Upstream acceptance evidence is current and verified. | doc/product-spec.md | — |
| `define-constraints-and-risks-to-define-acceptance-contract` | `define-constraints-and-risks` | `consumes` | `define-acceptance-contract` | Upstream acceptance evidence is current and verified. | doc/constraints-and-risks.md | — |
| `define-architecture-and-interfaces-to-inventory-open-decisions` | `define-architecture-and-interfaces` | `consumes` | `inventory-open-decisions` | Upstream acceptance evidence is current and verified. | doc/architecture-spec.md | — |
| `define-acceptance-contract-to-inventory-open-decisions` | `define-acceptance-contract` | `consumes` | `inventory-open-decisions` | Upstream acceptance evidence is current and verified. | doc/acceptance-spec.md | — |
| `define-product-and-scope-to-verify-specification-set` | `define-product-and-scope` | `consumes` | `verify-specification-set` | Upstream acceptance evidence is current and verified. | doc/product-spec.md | — |
| `define-constraints-and-risks-to-verify-specification-set` | `define-constraints-and-risks` | `consumes` | `verify-specification-set` | Upstream acceptance evidence is current and verified. | doc/constraints-and-risks.md | — |
| `define-architecture-and-interfaces-to-verify-specification-set` | `define-architecture-and-interfaces` | `consumes` | `verify-specification-set` | Upstream acceptance evidence is current and verified. | doc/architecture-spec.md | — |
| `define-acceptance-contract-to-verify-specification-set` | `define-acceptance-contract` | `consumes` | `verify-specification-set` | Upstream acceptance evidence is current and verified. | doc/acceptance-spec.md | — |
| `inventory-open-decisions-to-verify-specification-set` | `inventory-open-decisions` | `consumes` | `verify-specification-set` | Upstream acceptance evidence is current and verified. | doc/open-questions.md | — |
| `verify-specification-set-to-approve-specification` | `verify-specification-set` | `consumes` | `approve-specification` | Upstream acceptance evidence is current and verified. | artifact:specification-verification | — |
| `approve-specification-to-implement` | `approve-specification` | `consumes` | `implement` | Upstream acceptance evidence is current and verified. | artifact:specification-approval | — |
| `define-product-and-scope-to-implement` | `define-product-and-scope` | `consumes` | `implement` | Upstream acceptance evidence is current and verified. | doc/product-spec.md | — |
| `define-constraints-and-risks-to-implement` | `define-constraints-and-risks` | `consumes` | `implement` | Upstream acceptance evidence is current and verified. | doc/constraints-and-risks.md | — |
| `define-architecture-and-interfaces-to-implement` | `define-architecture-and-interfaces` | `consumes` | `implement` | Upstream acceptance evidence is current and verified. | doc/architecture-spec.md | — |
| `define-acceptance-contract-to-implement` | `define-acceptance-contract` | `consumes` | `implement` | Upstream acceptance evidence is current and verified. | doc/acceptance-spec.md | — |
| `inventory-open-decisions-to-implement` | `inventory-open-decisions` | `consumes` | `implement` | Upstream acceptance evidence is current and verified. | doc/open-questions.md | — |
| `implement-to-verify-delivery` | `implement` | `consumes` | `verify-delivery` | Upstream acceptance evidence is current and verified. | artifact:implementation | — |
| `verify-delivery-to-finish` | `verify-delivery` | `consumes` | `finish` | Upstream acceptance evidence is current and verified. | artifact:delivery-verification | — |
| `approve-specification-approves-implement` | `approve-specification` | `approves` | `implement` | Upstream acceptance evidence is current and verified. | artifact:specification-approval | — |
| `verify-specification-set-feedback-to-inventory-open-decisions` | `verify-specification-set` | `feedback` | `inventory-open-decisions` | Acceptance evidence identifies a correctable failure. | artifact:specification-verification | max 2; Verification passes or two repair traversals exhaust and escalate to human review. |
| `verify-delivery-feedback-to-implement` | `verify-delivery` | `feedback` | `implement` | Acceptance evidence identifies a correctable failure. | artifact:delivery-verification | max 2; Verification passes or two repair traversals exhaust and escalate to human review. |

## Node contracts

### `capture-project-context` — Capture Project Context

- Goal: Produce accepted, reviewable evidence for capture project context.
- Executor instructions: Perform capture project context within declared permissions and record acceptance evidence.
- Inputs: —
- Resources: —
- Permissions: read [project]; write [—]; external [—]; destructive `false`
- Execution: max `2` attempt(s), `30` minute(s); Every acceptance criterion has durable evidence.
- Side effects: `none` — Produces evidence without mutating project state.
- Rollback: none
- Approval required: `false`
- Acceptance:
  - `evidence-accepted` (artifact): The capture project context result satisfies its declared goal and is independently inspectable. Evidence: `evidence:capture-project-context`

### `define-product-and-scope` — Define Product And Scope

- Goal: Produce accepted, reviewable evidence for define product and scope.
- Executor instructions: Perform define product and scope within declared permissions and record acceptance evidence.
- Inputs: artifact:project-context
- Resources: doc/product-spec.md
- Permissions: read [project]; write [doc/product-spec.md]; external [—]; destructive `false`
- Execution: max `2` attempt(s), `30` minute(s); Every acceptance criterion has durable evidence.
- Side effects: `reversible` — Define Product And Scope writes bounded project artifacts.
- Rollback: Restore files changed by define-product-and-scope from version control.
- Approval required: `false`
- Acceptance:
  - `evidence-accepted` (artifact): The define product and scope result satisfies its declared goal and is independently inspectable. Evidence: `evidence:define-product-and-scope`

### `define-constraints-and-risks` — Define Constraints And Risks

- Goal: Produce accepted, reviewable evidence for define constraints and risks.
- Executor instructions: Perform define constraints and risks within declared permissions and record acceptance evidence.
- Inputs: artifact:project-context
- Resources: doc/constraints-and-risks.md
- Permissions: read [project]; write [doc/constraints-and-risks.md]; external [—]; destructive `false`
- Execution: max `2` attempt(s), `30` minute(s); Every acceptance criterion has durable evidence.
- Side effects: `reversible` — Define Constraints And Risks writes bounded project artifacts.
- Rollback: Restore files changed by define-constraints-and-risks from version control.
- Approval required: `false`
- Acceptance:
  - `evidence-accepted` (artifact): The define constraints and risks result satisfies its declared goal and is independently inspectable. Evidence: `evidence:define-constraints-and-risks`

### `define-architecture-and-interfaces` — Define Architecture And Interfaces

- Goal: Produce accepted, reviewable evidence for define architecture and interfaces.
- Executor instructions: Perform define architecture and interfaces within declared permissions and record acceptance evidence.
- Inputs: doc/product-spec.md, doc/constraints-and-risks.md
- Resources: doc/architecture-spec.md
- Permissions: read [project]; write [doc/architecture-spec.md]; external [—]; destructive `false`
- Execution: max `2` attempt(s), `30` minute(s); Every acceptance criterion has durable evidence.
- Side effects: `reversible` — Define Architecture And Interfaces writes bounded project artifacts.
- Rollback: Restore files changed by define-architecture-and-interfaces from version control.
- Approval required: `false`
- Acceptance:
  - `evidence-accepted` (artifact): The define architecture and interfaces result satisfies its declared goal and is independently inspectable. Evidence: `evidence:define-architecture-and-interfaces`

### `define-acceptance-contract` — Define Acceptance Contract

- Goal: Produce accepted, reviewable evidence for define acceptance contract.
- Executor instructions: Perform define acceptance contract within declared permissions and record acceptance evidence.
- Inputs: doc/product-spec.md, doc/constraints-and-risks.md
- Resources: doc/acceptance-spec.md
- Permissions: read [project]; write [doc/acceptance-spec.md]; external [—]; destructive `false`
- Execution: max `2` attempt(s), `30` minute(s); Every acceptance criterion has durable evidence.
- Side effects: `reversible` — Define Acceptance Contract writes bounded project artifacts.
- Rollback: Restore files changed by define-acceptance-contract from version control.
- Approval required: `false`
- Acceptance:
  - `evidence-accepted` (artifact): The define acceptance contract result satisfies its declared goal and is independently inspectable. Evidence: `evidence:define-acceptance-contract`

### `inventory-open-decisions` — Inventory Open Decisions

- Goal: Produce accepted, reviewable evidence for inventory open decisions.
- Executor instructions: Perform inventory open decisions within declared permissions and record acceptance evidence.
- Inputs: doc/architecture-spec.md, doc/acceptance-spec.md
- Resources: doc/open-questions.md
- Permissions: read [project]; write [doc/open-questions.md]; external [—]; destructive `false`
- Execution: max `2` attempt(s), `30` minute(s); Every acceptance criterion has durable evidence.
- Side effects: `reversible` — Inventory Open Decisions writes bounded project artifacts.
- Rollback: Restore files changed by inventory-open-decisions from version control.
- Approval required: `false`
- Acceptance:
  - `evidence-accepted` (artifact): The inventory open decisions result satisfies its declared goal and is independently inspectable. Evidence: `evidence:inventory-open-decisions`

### `verify-specification-set` — Verify Specification Set

- Goal: Produce accepted, reviewable evidence for verify specification set.
- Executor instructions: Perform verify specification set within declared permissions and record acceptance evidence.
- Inputs: doc/product-spec.md, doc/constraints-and-risks.md, doc/architecture-spec.md, doc/acceptance-spec.md, doc/open-questions.md
- Resources: —
- Permissions: read [project]; write [—]; external [—]; destructive `false`
- Execution: max `2` attempt(s), `30` minute(s); Every acceptance criterion has durable evidence.
- Side effects: `none` — Produces evidence without mutating project state.
- Rollback: none
- Approval required: `false`
- Acceptance:
  - `evidence-accepted` (artifact): The verify specification set result satisfies its declared goal and is independently inspectable. Evidence: `evidence:verify-specification-set`

### `approve-specification` — Approve Specification

- Goal: Produce accepted, reviewable evidence for approve specification.
- Executor instructions: Perform approve specification within declared permissions and record acceptance evidence.
- Inputs: artifact:specification-verification
- Resources: —
- Permissions: read [project]; write [—]; external [—]; destructive `false`
- Execution: max `2` attempt(s), `30` minute(s); Every acceptance criterion has durable evidence.
- Side effects: `none` — Produces evidence without mutating project state.
- Rollback: none
- Approval required: `false`
- Acceptance:
  - `evidence-accepted` (review): The approve specification result satisfies its declared goal and is independently inspectable. Evidence: `evidence:approve-specification`

### `implement` — Implement

- Goal: Produce accepted, reviewable evidence for implement.
- Executor instructions: Perform implement within declared permissions and record acceptance evidence.
- Inputs: artifact:specification-approval, doc/product-spec.md, doc/constraints-and-risks.md, doc/architecture-spec.md, doc/acceptance-spec.md, doc/open-questions.md
- Resources: project implementation
- Permissions: read [project]; write [project implementation]; external [—]; destructive `false`
- Execution: max `2` attempt(s), `30` minute(s); Every acceptance criterion has durable evidence.
- Side effects: `reversible` — Implement writes bounded project artifacts.
- Rollback: Restore files changed by implement from version control.
- Approval required: `false`
- Acceptance:
  - `evidence-accepted` (artifact): The implement result satisfies its declared goal and is independently inspectable. Evidence: `evidence:implement`

### `verify-delivery` — Verify Delivery

- Goal: Produce accepted, reviewable evidence for verify delivery.
- Executor instructions: Perform verify delivery within declared permissions and record acceptance evidence.
- Inputs: artifact:implementation
- Resources: —
- Permissions: read [project]; write [—]; external [—]; destructive `false`
- Execution: max `2` attempt(s), `30` minute(s); Every acceptance criterion has durable evidence.
- Side effects: `none` — Produces evidence without mutating project state.
- Rollback: none
- Approval required: `false`
- Acceptance:
  - `evidence-accepted` (artifact): The verify delivery result satisfies its declared goal and is independently inspectable. Evidence: `evidence:verify-delivery`

### `finish` — Finish

- Goal: Produce accepted, reviewable evidence for finish.
- Executor instructions: Perform finish within declared permissions and record acceptance evidence.
- Inputs: artifact:delivery-verification
- Resources: reports/delivery-record.md
- Permissions: read [project]; write [reports/delivery-record.md]; external [—]; destructive `false`
- Execution: max `2` attempt(s), `30` minute(s); Every acceptance criterion has durable evidence.
- Side effects: `reversible` — Finish writes bounded project artifacts.
- Rollback: Restore files changed by finish from version control.
- Approval required: `false`
- Acceptance:
  - `evidence-accepted` (artifact): The finish result satisfies its declared goal and is independently inspectable. Evidence: `evidence:finish`

## Assumptions

- Project-specific commands and adapter bindings are added only after inspecting the project.

## Risks

- A scaffold is not execution proof; each node still requires project-specific evidence.

## Provenance and validation

Project instructions: none declared.

Canonical source: `development-graph.json`

Run these commands from the `graph-development` skill root after setting `PROJECT_ROOT` to this project's root:

```bash
: "${PROJECT_ROOT:?set PROJECT_ROOT to this project directory}"
python3 scripts/validate_graph.py "$PROJECT_ROOT/development-graph.json"
python3 scripts/render_graph.py "$PROJECT_ROOT/development-graph.json" --output "$PROJECT_ROOT/development-graph.md"
python3 scripts/validate_graph.py "$PROJECT_ROOT/development-graph.json" --markdown "$PROJECT_ROOT/development-graph.md"
```
