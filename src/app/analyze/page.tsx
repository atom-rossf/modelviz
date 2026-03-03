// src/app/analyze/page.tsx
"use client";

import { useEffect, useCallback, lazy, Suspense } from "react";
import { useRouter } from "next/navigation";
import { useModel } from "@/context/ModelContext";
import { buildModelMetadataForLLM } from "@/lib/openai-client";

const ERDWrapper = lazy(() => import("@/components/diagrams/ERDWrapper"));
const StarSchemaWrapper = lazy(() => import("@/components/diagrams/StarSchemaWrapper"));
const DataSourcesWrapper = lazy(() => import("@/components/diagrams/DataSourcesWrapper"));
const RLSWrapper = lazy(() => import("@/components/diagrams/RLSWrapper"));

/* ------------------------------------------------------------------ */
/*  Shared UI helpers                                                  */
/* ------------------------------------------------------------------ */

function Badge({
  children,
  variant = "default",
}: {
  children: React.ReactNode;
  variant?: "default" | "blue" | "green" | "amber" | "red" | "indigo";
}) {
  const colors = {
    default: "bg-gray-700 text-gray-200",
    blue: "bg-blue-900/60 text-blue-300 border border-blue-700/50",
    green: "bg-emerald-900/60 text-emerald-300 border border-emerald-700/50",
    amber: "bg-amber-900/60 text-amber-300 border border-amber-700/50",
    red: "bg-red-900/60 text-red-300 border border-red-700/50",
    indigo: "bg-indigo-900/60 text-indigo-300 border border-indigo-700/50",
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium ${colors[variant]}`}
    >
      {children}
    </span>
  );
}

function dataSourceBadgeVariant(
  mode: string
): "blue" | "green" | "amber" | "red" {
  if (mode.includes("Direct Lake") || mode.includes("directLake")) return "green";
  if (mode.includes("DirectQuery") || mode.includes("DQ") || mode.includes("directQuery")) return "blue";
  if (mode.includes("Import") || mode.includes("import")) return "amber";
  return "red";
}

function DiagramLoadingFallback({ label }: { label: string }) {
  return (
    <div className="w-full h-[700px] bg-gray-950 rounded-xl border border-gray-800 flex items-center justify-center">
      <div className="flex items-center gap-3 text-gray-400">
        <div className="w-5 h-5 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
        <span className="text-sm">Loading {label}...</span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Tab definitions                                                    */
/* ------------------------------------------------------------------ */

const DIAGRAM_TABS = [
  {
    id: "erd",
    label: "ERD",
    anchor: "erd",
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          d="M4 5a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1H5a1 1 0 01-1-1V5zm10 0a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 01-1-1V5zM4 15a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1H5a1 1 0 01-1-1v-4zm10 0a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 01-1-1v-4z"
        />
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M10 7h4m-2-2v14" />
      </svg>
    ),
  },
  {
    id: "star-schema",
    label: "Star Schema",
    anchor: "star-schema",
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z"
        />
      </svg>
    ),
  },
  {
    id: "data-sources",
    label: "Data Sources",
    anchor: "data-sources",
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          d="M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4m0 5c0 2.21-3.582 4-8 4s-8-1.79-8-4"
        />
      </svg>
    ),
  },
  {
    id: "rls-roles",
    label: "RLS Roles",
    anchor: "rls-roles",
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
        />
      </svg>
    ),
  },
] as const;

/* ------------------------------------------------------------------ */
/*  Page component                                                     */
/* ------------------------------------------------------------------ */

export default function AnalyzePage() {
  const router = useRouter();
  const {
    parsedModel,
    reduceToSemantics,
    setReduceToSemantics,
    activeDiagramTab,
    setActiveDiagramTab,
    aiSummary,
    setAiSummary,
    aiSummaryLoading,
    setAiSummaryLoading,
  } = useModel();

  // Redirect if no model loaded
  useEffect(() => {
    if (!parsedModel) {
      router.push("/");
    }
  }, [parsedModel, router]);

  // Fetch AI summary on mount
  const fetchAiSummary = useCallback(async () => {
    if (!parsedModel || aiSummary || aiSummaryLoading) return;
    setAiSummaryLoading(true);
    try {
      const metadata = buildModelMetadataForLLM(parsedModel);
      const res = await fetch("/api/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ modelMetadata: metadata }),
      });
      const data = await res.json();
      if (data.summary) {
        setAiSummary(data.summary);
      } else if (data.error) {
        setAiSummary(`[AI summary unavailable: ${data.error}]`);
      }
    } catch (err) {
      console.error("Failed to fetch AI summary:", err);
      setAiSummary("[AI summary unavailable — could not reach the API]");
    } finally {
      setAiSummaryLoading(false);
    }
  }, [parsedModel, aiSummary, aiSummaryLoading, setAiSummary, setAiSummaryLoading]);

  useEffect(() => {
    fetchAiSummary();
  }, [fetchAiSummary]);

  if (!parsedModel) {
    return null;
  }

  const {
    platform,
    tables,
    relationships,
    roles,
    stats,
    dataSourceMode,
    dataSourceTarget,
  } = parsedModel;

  // Obfuscation helpers
  const displayTableName = (name: string, idx: number) =>
    reduceToSemantics ? `Table_${idx + 1}` : name;

  const displayColumnName = (name: string, idx: number) =>
    reduceToSemantics ? `Column_${idx + 1}` : name;

  return (
    <main className="min-h-screen">
      {/* Header */}
      <header className="border-b border-gray-800 bg-gray-950/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              onClick={() => router.push("/")}
              className="text-gray-400 hover:text-white transition-colors"
              title="Back to upload"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <h1 className="text-lg font-semibold text-white">
              Model<span className="text-blue-500">Viz</span>
            </h1>
            <span className="text-sm text-gray-500">{platform.displayName}</span>
          </div>

          {/* Reduce to Semantics Toggle */}
          <div className="flex items-center gap-3">
            <label
              className="flex items-center gap-2 cursor-pointer group"
              title="Hide sensitive column names, measures, and expressions for safe sharing"
            >
              <span className="text-xs text-gray-400 group-hover:text-gray-300 transition-colors">
                Reduce to Semantics
              </span>
              <button
                role="switch"
                aria-checked={reduceToSemantics}
                onClick={() => setReduceToSemantics(!reduceToSemantics)}
                className={`
                  relative inline-flex h-5 w-9 items-center rounded-full transition-colors
                  ${reduceToSemantics ? "bg-blue-600" : "bg-gray-700"}
                `}
              >
                <span
                  className={`
                    inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform
                    ${reduceToSemantics ? "translate-x-4.5" : "translate-x-0.5"}
                  `}
                />
              </button>
            </label>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 py-8 space-y-8">
        {/* Model Summary Card */}
        <section id="summary">
          <h2 className="text-xl font-semibold text-white mb-4">Model Summary</h2>
          <div className="bg-gray-900 border border-gray-800 rounded-xl p-6 space-y-6">
            {/* Stats Grid */}
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              <div className="bg-gray-800/50 rounded-lg p-4 text-center">
                <p className="text-2xl font-bold text-white">{stats.tableCount}</p>
                <p className="text-xs text-gray-400 mt-1">Tables</p>
              </div>
              <div className="bg-gray-800/50 rounded-lg p-4 text-center">
                <p className="text-2xl font-bold text-white">{stats.measureCount}</p>
                <p className="text-xs text-gray-400 mt-1">Measures</p>
              </div>
              <div className="bg-gray-800/50 rounded-lg p-4 text-center">
                <p className="text-2xl font-bold text-white">{stats.columnCount}</p>
                <p className="text-xs text-gray-400 mt-1">Columns</p>
              </div>
              <div className="bg-gray-800/50 rounded-lg p-4 text-center">
                <p className="text-2xl font-bold text-white">{stats.relationshipCount}</p>
                <p className="text-xs text-gray-400 mt-1">Relationships</p>
              </div>
              <div className="bg-gray-800/50 rounded-lg p-4 text-center">
                <p className="text-2xl font-bold text-white">{stats.roleCount}</p>
                <p className="text-xs text-gray-400 mt-1">RLS Roles</p>
              </div>
            </div>

            {/* Data Source Info */}
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-sm text-gray-400">Data Source:</span>
              <Badge variant={dataSourceBadgeVariant(dataSourceMode)}>{dataSourceMode}</Badge>
              <Badge variant={dataSourceBadgeVariant(dataSourceTarget)}>{dataSourceTarget}</Badge>
            </div>

            {/* Table List */}
            <div>
              <h3 className="text-sm font-medium text-gray-300 mb-3">Tables</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-gray-500 border-b border-gray-800">
                      <th className="pb-2 pr-4">Name</th>
                      <th className="pb-2 pr-4">Columns</th>
                      <th className="pb-2 pr-4">Measures</th>
                      <th className="pb-2 pr-4">Partition Mode</th>
                      <th className="pb-2">Type</th>
                    </tr>
                  </thead>
                  <tbody className="text-gray-300">
                    {tables.map((t, idx) => (
                      <tr key={t.name} className="border-b border-gray-800/50 hover:bg-gray-800/30">
                        <td className="py-2 pr-4 font-mono text-xs">
                          {displayTableName(t.name, idx)}
                        </td>
                        <td className="py-2 pr-4">{t.columns.length}</td>
                        <td className="py-2 pr-4">{t.measures.length}</td>
                        <td className="py-2 pr-4">
                          <Badge variant={dataSourceBadgeVariant(t.partition?.mode ?? "")}>
                            {t.partition?.mode ?? "—"}
                          </Badge>
                        </td>
                        <td className="py-2">
                          <span className="text-xs text-gray-500">
                            {t.partition?.type ?? "—"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Relationships */}
            <div>
              <h3 className="text-sm font-medium text-gray-300 mb-3">Relationships</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-gray-500 border-b border-gray-800">
                      <th className="pb-2 pr-4">From (Many)</th>
                      <th className="pb-2 pr-4"></th>
                      <th className="pb-2 pr-4">To (One)</th>
                      <th className="pb-2">Cross Filter</th>
                    </tr>
                  </thead>
                  <tbody className="text-gray-300">
                    {relationships.map((r) => {
                      const fromTableIdx = tables.findIndex((t) => t.name === r.fromTable);
                      const toTableIdx = tables.findIndex((t) => t.name === r.toTable);
                      return (
                        <tr key={r.id} className="border-b border-gray-800/50 hover:bg-gray-800/30">
                          <td className="py-2 pr-4 font-mono text-xs">
                            {reduceToSemantics
                              ? `Table_${fromTableIdx + 1}.Column`
                              : `${r.fromTable}.${r.fromColumn}`}
                          </td>
                          <td className="py-2 pr-4 text-gray-500">→</td>
                          <td className="py-2 pr-4 font-mono text-xs">
                            {reduceToSemantics
                              ? `Table_${toTableIdx + 1}.Column`
                              : `${r.toTable}.${r.toColumn}`}
                          </td>
                          <td className="py-2">
                            {r.crossFilteringBehavior ? (
                              <Badge variant="amber">{r.crossFilteringBehavior}</Badge>
                            ) : (
                              <span className="text-gray-600">single</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* RLS Roles */}
            {roles.length > 0 && (
              <div>
                <h3 className="text-sm font-medium text-gray-300 mb-3">Row-Level Security Roles</h3>
                <div className="space-y-3">
                  {roles.map((role) => (
                    <div key={role.name} className="bg-gray-800/50 rounded-lg p-4">
                      <div className="flex items-center gap-2 mb-2">
                        <Badge variant="red">{reduceToSemantics ? "Role" : role.name}</Badge>
                        <span className="text-xs text-gray-500">
                          Permission: {role.modelPermission}
                        </span>
                      </div>
                      {role.tablePermissions.map((tp) => {
                        const tableIdx = tables.findIndex((t) => t.name === tp.tableName);
                        return (
                          <div key={tp.tableName} className="ml-4 text-xs text-gray-400">
                            <span className="font-mono text-gray-300">
                              {reduceToSemantics ? `Table_${tableIdx + 1}` : tp.tableName}
                            </span>
                            {!reduceToSemantics && (
                              <span className="ml-2 text-gray-500">= {tp.filterExpression}</span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Column Details (collapsible per table) */}
            {!reduceToSemantics && (
              <div>
                <h3 className="text-sm font-medium text-gray-300 mb-3">Column Details</h3>
                <div className="space-y-2">
                  {tables
                    .filter((t) => t.columns.length > 0)
                    .map((t) => (
                      <details key={t.name} className="group">
                        <summary className="cursor-pointer text-sm text-gray-400 hover:text-gray-200 py-1">
                          <span className="font-mono">{t.name}</span>
                          <span className="text-gray-600 ml-2">
                            ({t.columns.length} columns, {t.measures.length} measures)
                          </span>
                        </summary>
                        <div className="ml-4 mt-2 overflow-x-auto">
                          <table className="w-full text-xs">
                            <thead>
                              <tr className="text-left text-gray-600 border-b border-gray-800">
                                <th className="pb-1 pr-3">Column</th>
                                <th className="pb-1 pr-3">Data Type</th>
                                <th className="pb-1 pr-3">Source Column</th>
                                <th className="pb-1">Hidden</th>
                              </tr>
                            </thead>
                            <tbody className="text-gray-400">
                              {t.columns.map((c, cIdx) => (
                                <tr key={c.name} className="border-b border-gray-800/30">
                                  <td className="py-1 pr-3 font-mono">
                                    {displayColumnName(c.name, cIdx)}
                                  </td>
                                  <td className="py-1 pr-3">{c.dataType || "—"}</td>
                                  <td className="py-1 pr-3 font-mono text-gray-500">
                                    {c.sourceColumn || "—"}
                                  </td>
                                  <td className="py-1">{c.isHidden ? "yes" : ""}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                          {t.measures.length > 0 && (
                            <div className="mt-2">
                              <p className="text-xs text-gray-500 mb-1">Measures:</p>
                              <div className="space-y-1">
                                {t.measures.map((m) => (
                                  <div key={m.name} className="text-xs font-mono text-gray-400">
                                    {m.name}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </details>
                    ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* AI Summary */}
        <section>
          <h2 className="text-xl font-semibold text-white mb-4">AI Architecture Summary</h2>
          <div className="bg-gray-900 border border-gray-800 rounded-xl p-6">
            {aiSummaryLoading ? (
              <div className="flex items-center gap-3 text-gray-400">
                <div className="w-4 h-4 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                <span className="text-sm">Generating architecture summary...</span>
              </div>
            ) : aiSummary ? (
              <div className="text-sm text-gray-300 leading-relaxed whitespace-pre-wrap">
                {reduceToSemantics
                  ? "[AI summary hidden in Reduce to Semantics mode]"
                  : aiSummary}
              </div>
            ) : (
              <p className="text-sm text-gray-500">
                AI summary will appear here once generated.
              </p>
            )}
          </div>
        </section>

        {/* ============================================================ */}
        {/*  Diagrams Section with Tab Navigation                        */}
        {/* ============================================================ */}
        <section id="diagrams">
          <h2 className="text-xl font-semibold text-white mb-4">Diagrams</h2>

          {/* Tab Bar */}
          <div className="flex items-center gap-1 mb-4 bg-gray-900 border border-gray-800 rounded-lg p-1 w-fit">
            {DIAGRAM_TABS.map((tab) => {
              const isActive = activeDiagramTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveDiagramTab(tab.id)}
                  className={`
                    flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all
                    ${
                      isActive
                        ? "bg-blue-600 text-white shadow-lg shadow-blue-600/20"
                        : "text-gray-400 hover:text-gray-200 hover:bg-gray-800"
                    }
                  `}
                >
                  {tab.icon}
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Tab Content */}
          <div id={activeDiagramTab}>
            {activeDiagramTab === "erd" && (
              <div>
                <p className="text-sm text-gray-500 mb-3">
                  Full entity-relationship diagram showing all tables, columns, data types, and relationships.
                </p>
                <Suspense fallback={<DiagramLoadingFallback label="ERD diagram" />}>
                  <ERDWrapper model={parsedModel} reduceToSemantics={reduceToSemantics} />
                </Suspense>
              </div>
            )}

            {activeDiagramTab === "star-schema" && (
              <div>
                <p className="text-sm text-gray-500 mb-3">
                  High-level star/snowflake schema view — tables classified by role (fact, dimension, bridge, measure, utility).
                </p>
                <Suspense fallback={<DiagramLoadingFallback label="Star Schema diagram" />}>
                  <StarSchemaWrapper model={parsedModel} reduceToSemantics={reduceToSemantics} />
                </Suspense>
              </div>
            )}

            {activeDiagramTab === "data-sources" && (
              <div>
                <p className="text-sm text-gray-500 mb-3">
                  Data pipeline view — shows how data flows from sources through expressions into tables.
                </p>
                <Suspense fallback={<DiagramLoadingFallback label="Data Sources diagram" />}>
                  <DataSourcesWrapper model={parsedModel} reduceToSemantics={reduceToSemantics} />
                </Suspense>
              </div>
            )}

            {activeDiagramTab === "rls-roles" && (
              <div>
                <p className="text-sm text-gray-500 mb-3">
                  Row-Level Security filter flow — shows how RLS roles filter tables and propagate through relationship chains.
                </p>
                <Suspense fallback={<DiagramLoadingFallback label="RLS Roles diagram" />}>
                  <RLSWrapper model={parsedModel} reduceToSemantics={reduceToSemantics} />
                </Suspense>
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
