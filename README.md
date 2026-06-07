# ModelViz — Semantic Model Visualizer

ModelViz is a Next.js web application that parses Power BI / Microsoft Fabric Semantic Model `.zip` archives locally and renders deterministic model summaries and interactive diagrams.

## Features

- **Upload & Validation** — Drag-and-drop `.zip` upload with structural validation for `.SemanticModel/`, `model.tmdl`, `relationships.tmdl`, and table definitions.
- **Deterministic TMDL Parsing** — Local parser for semantic model artifacts including tables, columns, measures, relationships, expressions, roles, and model metadata.
- **Data Source Classification** — Automatic detection of Import, DirectQuery, Direct Lake, and Composite/Mixed Mode configurations.
- **Model Summary** — Local dashboard showing table counts, measure counts, column counts, relationships, RLS roles, data-source badges, and detailed metadata tables.
- **Interactive Diagrams** — Entity relationship, star schema, data-source flow, and RLS role diagrams rendered from the parsed model.
- **Reduce to Semantics** — Toggle to obfuscate sensitive table, column, measure, and expression details for safer sharing.
- **RLS Inspection** — Display Row-Level Security roles and their table filter expressions.

## Tech Stack

- **Framework:** Next.js 16 with App Router, TypeScript, and Tailwind CSS v4.
- **Diagram Rendering:** React Flow (`@xyflow/react`) and dagre.
- **File Handling:** Client-side zip extraction via `jszip`.
- **Notifications:** `sonner` toast notifications.
- **Runtime Model:** Local-only deterministic parsing and rendering. No external API calls, analytics beacons, or service credentials are required.

## Getting Started

```bash
npm install
npm run dev
```

Open the local development URL, upload a semantic model `.zip`, and inspect the generated summaries and diagrams.
