# ModelViz — Semantic Model Visualizer

A Next.js web application that parses Power BI / Microsoft Fabric Semantic Model `.zip` archives and renders interactive diagrams.

## Features (Phase 1)

- **Upload & Validation** — Drag-and-drop `.zip` upload with structural validation (checks for `.SemanticModel/` directory, `model.tmdl`, `relationships.tmdl`, and table definitions)
- **TMDL Parser** — Comprehensive deterministic parser for all TMDL file types: tables, columns, measures, relationships, expressions, roles, and model metadata
- **Data Source Classification** — Automatic detection of Import, DirectQuery, Direct Lake, and Composite/Mixed Mode configurations
- **Model Summary** — Interactive dashboard showing table counts, measure counts, column counts, relationships, and RLS roles
- **AI Architecture Summary** — GPT-4.1-mini powered natural-language analysis of the model architecture (server-side API route)
- **Reduce to Semantics** — Toggle to obfuscate sensitive column names, measures, and expressions for safe sharing
- **RLS Visualization** — Display of Row-Level Security roles and their filter expressions

## Tech Stack

- **Framework:** Next.js 16 (App Router, TypeScript, Tailwind CSS v4)
- **Diagram Rendering:** React Flow (`@xyflow/react`) + dagre (Phase 2+)
- **File Handling:** Client-side zip extraction via `jszip`
- **Notifications:** `sonner` toast notifications
- **AI:** OpenAI SDK (GPT-4.1-mini via server-side API route)
- **Analytics:** `@vercel/analytics`

## Getting Started

```bash
npm install
npm run dev
```

Create a `.env.local` file with your OpenAI API key:

```
OPENAI_API_KEY=sk-...
```

## Testing

A sample archive is included at `public/examples/Sales_Cube_DEV.SemanticModel_WithRLS.zip`.

Expected parse results:
- 15 tables, 98 measures, 275 columns
- 14 relationships
- 2 RLS roles (Branch Manager, Sales Rep)
- Data source: Direct Lake (OneLake)

## Roadmap

- **Phase 2:** TMDL Parser refinements
- **Phase 3:** ERD diagram (React Flow + dagre)
- **Phase 4:** Star schema + data source lineage diagrams
- **Phase 5:** Polish, RLS visualization, export, dark/light theme toggle
