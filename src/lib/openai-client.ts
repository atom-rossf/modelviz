// src/lib/openai-client.ts

import type { ParsedModel } from "./types";

/**
 * Build a concise metadata payload for the LLM.
 * Strips DAX expressions and large content to keep token usage low.
 */
export function buildModelMetadataForLLM(parsed: ParsedModel): object {
  return {
    modelName: parsed.platform.displayName,
    dataSourceMode: parsed.dataSourceMode,
    dataSourceTarget: parsed.dataSourceTarget,
    culture: parsed.model.culture,
    stats: parsed.stats,
    tables: parsed.tables.map((t) => ({
      name: t.name,
      columnCount: t.columns.length,
      measureCount: t.measures.length,
      columns: t.columns.map((c) => ({
        name: c.name,
        dataType: c.dataType,
        isHidden: c.isHidden || undefined,
      })),
      measures: t.measures.map((m) => m.name),
      partitionMode: t.partition?.mode ?? "unknown",
      partitionType: t.partition?.type ?? "unknown",
    })),
    relationships: parsed.relationships.map((r) => ({
      from: `${r.fromTable}.${r.fromColumn}`,
      to: `${r.toTable}.${r.toColumn}`,
      crossFilter: r.crossFilteringBehavior || undefined,
    })),
    roles: parsed.roles.map((r) => ({
      name: r.name,
      permission: r.modelPermission,
      filterTables: r.tablePermissions.map((tp) => tp.tableName),
    })),
    expressions: parsed.expressions.map((e) => e.name),
  };
}
