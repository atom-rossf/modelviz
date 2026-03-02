// src/lib/tmdl-parser.ts

import type JSZip from "jszip";
import type {
  ParsedModel,
  PlatformMetadata,
  TmdlColumn,
  TmdlExpression,
  TmdlMeasure,
  TmdlModelMetadata,
  TmdlPartition,
  TmdlRelationship,
  TmdlRole,
  TmdlTable,
  TmdlTablePermission,
  DataSourceMode,
  DataSourceTarget,
} from "./types";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function readFile(zip: JSZip, path: string): Promise<string | null> {
  const file = zip.files[path];
  if (!file) return null;
  return file.async("string");
}

/** Strip surrounding single-quotes from TMDL identifiers. */
function unquote(name: string): string {
  if (name.startsWith("'") && name.endsWith("'")) {
    return name.slice(1, -1);
  }
  return name;
}

/**
 * Count leading tab characters to determine indentation depth.
 * TMDL uses real \t characters for indentation.
 */
function indentLevel(line: string): number {
  let count = 0;
  for (const ch of line) {
    if (ch === "\t") count++;
    else break;
  }
  return count;
}

// ---------------------------------------------------------------------------
// .platform parser
// ---------------------------------------------------------------------------

function parsePlatform(raw: string): PlatformMetadata {
  try {
    const obj = JSON.parse(raw);
    return {
      type: obj?.metadata?.type ?? "SemanticModel",
      displayName: obj?.metadata?.displayName ?? "Unknown",
      logicalId: obj?.config?.logicalId ?? "",
    };
  } catch {
    return { type: "SemanticModel", displayName: "Unknown", logicalId: "" };
  }
}

// ---------------------------------------------------------------------------
// model.tmdl parser
// ---------------------------------------------------------------------------

function parseModelTmdl(raw: string): TmdlModelMetadata {
  const lines = raw.split("\n");
  const meta: TmdlModelMetadata = {
    culture: "",
    defaultPowerBIDataSourceVersion: "",
    sourceQueryCulture: "",
    annotations: {},
    tableRefs: [],
    roleRefs: [],
  };

  for (const line of lines) {
    const trimmed = line.trim();

    if (trimmed.startsWith("culture:")) {
      meta.culture = trimmed.replace("culture:", "").trim();
    } else if (trimmed.startsWith("defaultPowerBIDataSourceVersion:")) {
      meta.defaultPowerBIDataSourceVersion = trimmed
        .replace("defaultPowerBIDataSourceVersion:", "")
        .trim();
    } else if (trimmed.startsWith("sourceQueryCulture:")) {
      meta.sourceQueryCulture = trimmed
        .replace("sourceQueryCulture:", "")
        .trim();
    } else if (trimmed.startsWith("annotation ")) {
      const eqIdx = trimmed.indexOf("=");
      if (eqIdx > -1) {
        const key = trimmed.slice("annotation ".length, eqIdx).trim();
        const val = trimmed.slice(eqIdx + 1).trim();
        meta.annotations[key] = val;
      }
    } else if (trimmed.startsWith("ref table ")) {
      meta.tableRefs.push(unquote(trimmed.replace("ref table ", "").trim()));
    } else if (trimmed.startsWith("ref role ")) {
      meta.roleRefs.push(unquote(trimmed.replace("ref role ", "").trim()));
    }
  }

  return meta;
}

// ---------------------------------------------------------------------------
// relationships.tmdl parser
// ---------------------------------------------------------------------------

function parseRelationships(raw: string): TmdlRelationship[] {
  const lines = raw.split("\n");
  const relationships: TmdlRelationship[] = [];
  let current: TmdlRelationship | null = null;

  for (const line of lines) {
    const trimmed = line.trim();

    if (trimmed.startsWith("relationship ")) {
      if (current) relationships.push(current);
      const id = trimmed.replace("relationship ", "").trim();
      current = {
        id,
        fromTable: "",
        fromColumn: "",
        toTable: "",
        toColumn: "",
        crossFilteringBehavior: "",
        securityFilteringBehavior: "",
      };
    } else if (current) {
      if (trimmed.startsWith("fromColumn:")) {
        const val = trimmed.replace("fromColumn:", "").trim();
        const dotIdx = val.lastIndexOf(".");
        if (dotIdx > -1) {
          current.fromTable = unquote(val.slice(0, dotIdx));
          current.fromColumn = unquote(val.slice(dotIdx + 1));
        }
      } else if (trimmed.startsWith("toColumn:")) {
        const val = trimmed.replace("toColumn:", "").trim();
        const dotIdx = val.lastIndexOf(".");
        if (dotIdx > -1) {
          current.toTable = unquote(val.slice(0, dotIdx));
          current.toColumn = unquote(val.slice(dotIdx + 1));
        }
      } else if (trimmed.startsWith("crossFilteringBehavior:")) {
        current.crossFilteringBehavior = trimmed
          .replace("crossFilteringBehavior:", "")
          .trim();
      } else if (trimmed.startsWith("securityFilteringBehavior:")) {
        current.securityFilteringBehavior = trimmed
          .replace("securityFilteringBehavior:", "")
          .trim();
      }
    }
  }

  if (current) relationships.push(current);
  return relationships;
}

// ---------------------------------------------------------------------------
// expressions.tmdl parser
// ---------------------------------------------------------------------------

function parseExpressions(raw: string): TmdlExpression[] {
  const lines = raw.split("\n");
  const expressions: TmdlExpression[] = [];
  let current: TmdlExpression | null = null;
  let collectingExpression = false;
  let expressionLines: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    const indent = indentLevel(line);

    // New expression block at indent 0
    if (trimmed.startsWith("expression ") && indent === 0) {
      // Save previous
      if (current) {
        if (collectingExpression) {
          current.expression = expressionLines.join("\n").trim();
        }
        expressions.push(current);
      }

      // Parse: expression 'Name' = \n ... OR expression 'Name' = <inline>
      const afterKeyword = trimmed.slice("expression ".length);
      const eqIdx = afterKeyword.indexOf("=");
      let name = "";
      let inlineExpr = "";

      if (eqIdx > -1) {
        name = unquote(afterKeyword.slice(0, eqIdx).trim());
        inlineExpr = afterKeyword.slice(eqIdx + 1).trim();
      } else {
        name = unquote(afterKeyword.trim());
      }

      current = {
        name,
        expression: inlineExpr,
        lineageTag: "",
        annotations: {},
      };
      collectingExpression = !inlineExpr;
      expressionLines = [];
    } else if (current && indent >= 2 && collectingExpression) {
      // Continuation of multi-line expression body
      // Stop collecting when we hit a metadata line at indent 1
      if (indent === 1 && (trimmed.startsWith("lineageTag:") || trimmed.startsWith("annotation "))) {
        current.expression = expressionLines.join("\n").trim();
        collectingExpression = false;
        // Fall through to parse the metadata line
      } else {
        expressionLines.push(trimmed);
        continue;
      }
    }

    // Metadata lines at indent 1
    if (current && indent === 1) {
      if (trimmed.startsWith("lineageTag:")) {
        if (collectingExpression) {
          current.expression = expressionLines.join("\n").trim();
          collectingExpression = false;
        }
        current.lineageTag = trimmed.replace("lineageTag:", "").trim();
      } else if (trimmed.startsWith("annotation ")) {
        if (collectingExpression) {
          current.expression = expressionLines.join("\n").trim();
          collectingExpression = false;
        }
        const eqIdx = trimmed.indexOf("=");
        if (eqIdx > -1) {
          const key = trimmed.slice("annotation ".length, eqIdx).trim();
          const val = trimmed.slice(eqIdx + 1).trim();
          current.annotations[key] = val;
        }
      }
    }
  }

  if (current) {
    if (collectingExpression) {
      current.expression = expressionLines.join("\n").trim();
    }
    expressions.push(current);
  }

  return expressions;
}

// ---------------------------------------------------------------------------
// tables/*.tmdl parser
// ---------------------------------------------------------------------------

function parseTable(raw: string, fileName: string): TmdlTable {
  const lines = raw.split("\n");

  const table: TmdlTable = {
    name: "",
    lineageTag: "",
    sourceLineageTag: "",
    columns: [],
    measures: [],
    partition: null,
    annotations: {},
  };

  // Parse table name from first line
  const firstLine = lines[0]?.trim() ?? "";
  if (firstLine.startsWith("table ")) {
    table.name = unquote(firstLine.slice("table ".length).trim());
  } else {
    // Fallback: derive from filename
    table.name = fileName.replace(".tmdl", "");
  }

  // State machine for parsing
  type BlockType = "none" | "column" | "measure" | "partition";
  let blockType: BlockType = "none";
  let currentColumn: Partial<TmdlColumn> | null = null;
  let currentMeasure: Partial<TmdlMeasure> | null = null;
  let currentPartition: Partial<TmdlPartition> | null = null;
  let measureExprLines: string[] = [];
  let collectingMeasureExpr = false;
  let partitionSourceLines: string[] = [];
  let collectingPartitionSource = false;
  let inPartitionSourceBlock = false;

  function flushColumn() {
    if (currentColumn && currentColumn.name) {
      table.columns.push({
        name: currentColumn.name ?? "",
        dataType: currentColumn.dataType ?? "",
        sourceColumn: currentColumn.sourceColumn ?? "",
        isHidden: currentColumn.isHidden ?? false,
        isNameInferred: currentColumn.isNameInferred ?? false,
        formatString: currentColumn.formatString ?? "",
        summarizeBy: currentColumn.summarizeBy ?? "",
        lineageTag: currentColumn.lineageTag ?? "",
        sourceLineageTag: currentColumn.sourceLineageTag ?? "",
      });
    }
    currentColumn = null;
  }

  function flushMeasure() {
    if (currentMeasure && currentMeasure.name) {
      if (collectingMeasureExpr) {
        currentMeasure.expression =
          (currentMeasure.expression ?? "") +
          (measureExprLines.length > 0
            ? "\n" + measureExprLines.join("\n")
            : "");
        currentMeasure.expression = currentMeasure.expression.trim();
      }
      table.measures.push({
        name: currentMeasure.name ?? "",
        expression: currentMeasure.expression ?? "",
        formatString: currentMeasure.formatString ?? "",
        lineageTag: currentMeasure.lineageTag ?? "",
      });
    }
    currentMeasure = null;
    measureExprLines = [];
    collectingMeasureExpr = false;
  }

  function flushPartition() {
    if (currentPartition && currentPartition.name) {
      if (collectingPartitionSource) {
        currentPartition.sourceExpression = partitionSourceLines.join("\n").trim();
      }
      table.partition = {
        name: currentPartition.name ?? "",
        type: currentPartition.type ?? "",
        mode: currentPartition.mode ?? "",
        entityName: currentPartition.entityName ?? "",
        expressionSource: currentPartition.expressionSource ?? "",
        sourceExpression: currentPartition.sourceExpression ?? "",
      };
    }
    currentPartition = null;
    partitionSourceLines = [];
    collectingPartitionSource = false;
    inPartitionSourceBlock = false;
  }

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    const indent = indentLevel(line);

    // Skip empty lines
    if (trimmed === "") {
      if (collectingMeasureExpr) {
        measureExprLines.push("");
      }
      continue;
    }

    // Indent 1: top-level table properties or new block starts
    if (indent === 1) {
      // Check for new block
      if (trimmed.startsWith("column ")) {
        flushColumn();
        flushMeasure();
        flushPartition();
        blockType = "column";
        const colName = unquote(trimmed.slice("column ".length).trim());
        currentColumn = { name: colName };
        continue;
      }

      if (trimmed.startsWith("measure ")) {
        flushColumn();
        flushMeasure();
        flushPartition();
        blockType = "measure";

        // Parse: measure 'Name' = expression (single line) or measure 'Name' = \n (multi-line)
        const afterKeyword = trimmed.slice("measure ".length);
        const eqIdx = afterKeyword.indexOf("=");

        if (eqIdx > -1) {
          const name = unquote(afterKeyword.slice(0, eqIdx).trim());
          const expr = afterKeyword.slice(eqIdx + 1).trim();
          currentMeasure = { name, expression: expr };
          // If expression is empty after =, it's multi-line
          collectingMeasureExpr = expr === "";
          measureExprLines = [];
        } else {
          currentMeasure = { name: unquote(afterKeyword.trim()), expression: "" };
          collectingMeasureExpr = true;
          measureExprLines = [];
        }
        continue;
      }

      if (trimmed.startsWith("partition ")) {
        flushColumn();
        flushMeasure();
        flushPartition();
        blockType = "partition";

        // Parse: partition TableName = entity|calculated
        const afterKeyword = trimmed.slice("partition ".length);
        const eqIdx = afterKeyword.indexOf("=");
        let partName = "";
        let partType = "";

        if (eqIdx > -1) {
          partName = unquote(afterKeyword.slice(0, eqIdx).trim());
          partType = afterKeyword.slice(eqIdx + 1).trim();
        } else {
          partName = unquote(afterKeyword.trim());
        }

        currentPartition = { name: partName, type: partType };
        continue;
      }

      // Table-level properties at indent 1
      if (trimmed.startsWith("lineageTag:")) {
        if (blockType === "none") {
          table.lineageTag = trimmed.replace("lineageTag:", "").trim();
        }
        continue;
      }
      if (trimmed.startsWith("sourceLineageTag:")) {
        if (blockType === "none") {
          table.sourceLineageTag = trimmed.replace("sourceLineageTag:", "").trim();
        }
        continue;
      }
      if (trimmed.startsWith("annotation ") && blockType === "none") {
        const eqIdx = trimmed.indexOf("=");
        if (eqIdx > -1) {
          const key = trimmed.slice("annotation ".length, eqIdx).trim();
          const val = trimmed.slice(eqIdx + 1).trim();
          table.annotations[key] = val;
        }
        continue;
      }

      // If we're in a block and hit indent 1, it might be a table-level prop
      // that signals end of the current block
      // (This shouldn't normally happen in well-formed TMDL)
    }

    // Indent 2+: properties within a block
    if (indent >= 2) {
      if (blockType === "column" && currentColumn) {
        if (collectingMeasureExpr) {
          // Shouldn't happen, but defensive
          flushMeasure();
        }
        if (trimmed.startsWith("dataType:")) {
          currentColumn.dataType = trimmed.replace("dataType:", "").trim();
        } else if (trimmed.startsWith("sourceColumn:")) {
          currentColumn.sourceColumn = trimmed.replace("sourceColumn:", "").trim();
        } else if (trimmed.startsWith("formatString:")) {
          currentColumn.formatString = trimmed.replace("formatString:", "").trim();
        } else if (trimmed.startsWith("summarizeBy:")) {
          currentColumn.summarizeBy = trimmed.replace("summarizeBy:", "").trim();
        } else if (trimmed.startsWith("lineageTag:")) {
          currentColumn.lineageTag = trimmed.replace("lineageTag:", "").trim();
        } else if (trimmed.startsWith("sourceLineageTag:")) {
          currentColumn.sourceLineageTag = trimmed.replace("sourceLineageTag:", "").trim();
        } else if (trimmed === "isHidden") {
          currentColumn.isHidden = true;
        } else if (trimmed === "isNameInferred") {
          currentColumn.isNameInferred = true;
        }
      } else if (blockType === "measure" && currentMeasure) {
        if (collectingMeasureExpr) {
          // Check if this is a metadata line (lineageTag, formatString, annotation)
          if (
            trimmed.startsWith("lineageTag:") ||
            trimmed.startsWith("formatString:") ||
            trimmed.startsWith("annotation ")
          ) {
            // End of expression
            currentMeasure.expression =
              (currentMeasure.expression ?? "") +
              (measureExprLines.length > 0
                ? "\n" + measureExprLines.join("\n")
                : "");
            currentMeasure.expression = currentMeasure.expression.trim();
            collectingMeasureExpr = false;
            // Fall through to parse the metadata
          } else {
            // Still collecting expression lines
            measureExprLines.push(trimmed);
            continue;
          }
        }

        if (trimmed.startsWith("lineageTag:")) {
          currentMeasure.lineageTag = trimmed.replace("lineageTag:", "").trim();
        } else if (trimmed.startsWith("formatString:")) {
          currentMeasure.formatString = trimmed.replace("formatString:", "").trim();
        }
        // annotations within measures are ignored for now
      } else if (blockType === "partition" && currentPartition) {
        if (trimmed.startsWith("mode:")) {
          currentPartition.mode = trimmed.replace("mode:", "").trim();
        } else if (trimmed.startsWith("entityName:")) {
          currentPartition.entityName = trimmed.replace("entityName:", "").trim();
        } else if (trimmed.startsWith("expressionSource:")) {
          currentPartition.expressionSource = unquote(
            trimmed.replace("expressionSource:", "").trim()
          );
        } else if (trimmed === "source") {
          // Start of source block (indent 2)
          inPartitionSourceBlock = true;
        } else if (trimmed.startsWith("source =")) {
          // Calculated table source: source = ```...```
          const afterEq = trimmed.slice("source =".length).trim();
          if (afterEq.startsWith("```")) {
            // Multi-line calculated source
            collectingPartitionSource = true;
            partitionSourceLines = [];
            // Check if there's content on the same line after ```
            const afterBackticks = afterEq.slice(3).trim();
            if (afterBackticks && !afterBackticks.startsWith("```")) {
              partitionSourceLines.push(afterBackticks);
            }
          } else {
            currentPartition.sourceExpression = afterEq;
          }
        } else if (collectingPartitionSource) {
          if (trimmed === "```") {
            currentPartition.sourceExpression = partitionSourceLines.join("\n").trim();
            collectingPartitionSource = false;
          } else {
            partitionSourceLines.push(trimmed);
          }
        }
      }
    }
  }

  // Flush any remaining block
  flushColumn();
  flushMeasure();
  flushPartition();

  return table;
}

// ---------------------------------------------------------------------------
// roles/*.tmdl parser
// ---------------------------------------------------------------------------

function parseRole(raw: string): TmdlRole {
  const lines = raw.split("\n");
  const role: TmdlRole = {
    name: "",
    modelPermission: "",
    tablePermissions: [],
    annotations: {},
  };

  const firstLine = lines[0]?.trim() ?? "";
  if (firstLine.startsWith("role ")) {
    role.name = unquote(firstLine.slice("role ".length).trim());
  }

  for (let i = 1; i < lines.length; i++) {
    const trimmed = lines[i].trim();

    if (trimmed.startsWith("modelPermission:")) {
      role.modelPermission = trimmed.replace("modelPermission:", "").trim();
    } else if (trimmed.startsWith("tablePermission ")) {
      // Format: tablePermission tableName = DAXExpression
      const afterKeyword = trimmed.slice("tablePermission ".length);
      const eqIdx = afterKeyword.indexOf("=");
      if (eqIdx > -1) {
        const tableName = unquote(afterKeyword.slice(0, eqIdx).trim());
        const filterExpr = afterKeyword.slice(eqIdx + 1).trim();
        role.tablePermissions.push({
          tableName,
          filterExpression: filterExpr,
        } as TmdlTablePermission);
      }
    } else if (trimmed.startsWith("annotation ")) {
      const eqIdx = trimmed.indexOf("=");
      if (eqIdx > -1) {
        const key = trimmed.slice("annotation ".length, eqIdx).trim();
        const val = trimmed.slice(eqIdx + 1).trim();
        role.annotations[key] = val;
      }
    }
  }

  return role;
}

// ---------------------------------------------------------------------------
// Data source classification
// ---------------------------------------------------------------------------

function classifyDataSourceMode(tables: TmdlTable[]): DataSourceMode {
  const modes = new Set<string>();
  for (const t of tables) {
    if (t.partition?.mode) {
      modes.add(t.partition.mode.toLowerCase());
    }
  }

  // Filter out import-mode calculated tables (DATATABLE patterns)
  // These are measure containers, not real data sources
  const realModes = new Set<string>();
  for (const t of tables) {
    if (!t.partition?.mode) continue;
    const mode = t.partition.mode.toLowerCase();
    // If it's import but the source is a DATATABLE, skip it
    if (mode === "import" && t.partition.type === "calculated") {
      continue;
    }
    realModes.add(mode);
  }

  // If no real modes found, fall back to all modes
  const effectiveModes = realModes.size > 0 ? realModes : modes;

  if (effectiveModes.size === 0) return "Unknown";
  if (effectiveModes.size === 1) {
    const mode = [...effectiveModes][0];
    if (mode === "directlake") return "Direct Lake";
    if (mode === "directquery") return "DirectQuery";
    if (mode === "import") return "Import";
    if (mode === "dualstorage") return "Composite/Mixed Mode";
  }

  // Mixed modes
  if (effectiveModes.has("directquery") && effectiveModes.has("import")) {
    return "Composite/Mixed Mode";
  }
  if (effectiveModes.has("directlake")) {
    return "Direct Lake";
  }

  return "Composite/Mixed Mode";
}

function classifyDataSourceTarget(
  expressions: TmdlExpression[],
  tables: TmdlTable[],
  mode: DataSourceMode
): DataSourceTarget {
  // Check expressions for connection patterns
  const allExprText = expressions.map((e) => e.expression).join("\n");

  if (allExprText.includes("AnalysisServices.Database")) {
    return "DQ to Analysis Services";
  }
  if (
    allExprText.includes("Sql.Database") ||
    allExprText.includes("Sql.Server")
  ) {
    return "DQ to SQL Server";
  }
  if (
    allExprText.includes("onelake.dfs.fabric.microsoft.com") ||
    allExprText.includes("AzureStorage.DataLake") ||
    allExprText.includes("Lakehouse")
  ) {
    return "Direct Lake (OneLake)";
  }

  if (mode === "Import") return "Import (Embedded)";
  if (mode === "Direct Lake") return "Direct Lake (OneLake)";

  return "Unknown";
}

// ---------------------------------------------------------------------------
// Main entry point
// ---------------------------------------------------------------------------

export async function parseSemanticModel(
  zip: JSZip,
  rootPrefix: string
): Promise<ParsedModel> {
  // Parse .platform
  const platformRaw = await readFile(zip, `${rootPrefix}.platform`);
  const platform = parsePlatform(platformRaw ?? "{}");

  // Parse model.tmdl
  const modelRaw = await readFile(zip, `${rootPrefix}definition/model.tmdl`);
  const model = parseModelTmdl(modelRaw ?? "");

  // Parse relationships.tmdl
  const relRaw = await readFile(
    zip,
    `${rootPrefix}definition/relationships.tmdl`
  );
  const relationships = parseRelationships(relRaw ?? "");

  // Parse expressions.tmdl (optional)
  const exprRaw = await readFile(
    zip,
    `${rootPrefix}definition/expressions.tmdl`
  );
  const expressions = exprRaw ? parseExpressions(exprRaw) : [];

  // Parse tables
  const tables: TmdlTable[] = [];
  const allPaths = Object.keys(zip.files);
  const tablePaths = allPaths.filter(
    (p) =>
      p.startsWith(`${rootPrefix}definition/tables/`) && p.endsWith(".tmdl")
  );

  for (const tp of tablePaths) {
    const raw = await readFile(zip, tp);
    if (!raw) continue;
    const fileName = tp.split("/").pop() ?? "";
    tables.push(parseTable(raw, fileName));
  }

  // Parse roles (optional)
  const roles: TmdlRole[] = [];
  const rolePaths = allPaths.filter(
    (p) =>
      p.startsWith(`${rootPrefix}definition/roles/`) && p.endsWith(".tmdl")
  );
  for (const rp of rolePaths) {
    const raw = await readFile(zip, rp);
    if (!raw) continue;
    roles.push(parseRole(raw));
  }

  // Classify data source
  const dataSourceMode = classifyDataSourceMode(tables);
  const dataSourceTarget = classifyDataSourceTarget(
    expressions,
    tables,
    dataSourceMode
  );

  // Compute stats
  const measureCount = tables.reduce((sum, t) => sum + t.measures.length, 0);
  const columnCount = tables.reduce((sum, t) => sum + t.columns.length, 0);

  return {
    platform,
    model,
    tables,
    relationships,
    expressions,
    roles,
    dataSourceMode,
    dataSourceTarget,
    stats: {
      tableCount: tables.length,
      measureCount,
      columnCount,
      relationshipCount: relationships.length,
      roleCount: roles.length,
    },
  };
}
