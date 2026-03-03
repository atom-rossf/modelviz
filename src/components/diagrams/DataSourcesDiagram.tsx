// src/components/diagrams/DataSourcesDiagram.tsx
"use client";

import { useCallback, useEffect, useState, useMemo } from "react";
import {
  ReactFlow,
  MiniMap,
  Controls,
  Background,
  BackgroundVariant,
  useNodesState,
  useEdgesState,
  useReactFlow,
  type Node,
  type Edge,
  type NodeTypes,
  Panel,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import dagre from "dagre";
import { toast } from "sonner";

import type { ParsedModel, TmdlExpression, TmdlTable } from "@/lib/types";
import { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";

/* ------------------------------------------------------------------ */
/*  Custom node types for the data sources diagram                     */
/* ------------------------------------------------------------------ */

// --- Data Source Node ---
interface DataSourceNodeData {
  label: string;
  connectionType: string;
  connectionUrl: string;
  isDimmed: boolean;
  isHighlighted: boolean;
  [key: string]: unknown;
}

function DataSourceNodeRaw({ data }: NodeProps) {
  const { label, connectionType, connectionUrl, isDimmed, isHighlighted } =
    data as DataSourceNodeData;
  const opacity = isDimmed ? "opacity-20" : "opacity-100";
  const ring = isHighlighted ? "ring-2 ring-cyan-400/70 shadow-lg shadow-cyan-500/20" : "";

  return (
    <div
      className={`rounded-lg border border-cyan-700/60 bg-cyan-950/80 backdrop-blur-sm
        min-w-[200px] max-w-[280px] text-[11px] shadow-xl transition-all duration-200 ${opacity} ${ring}`}
    >
      <div className="px-3 py-2 rounded-t-lg border-b border-cyan-700/40 bg-cyan-900/60 flex items-center gap-2">
        <svg className="w-4 h-4 text-cyan-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4m0 5c0 2.21-3.582 4-8 4s-8-1.79-8-4" />
        </svg>
        <span className="font-semibold text-cyan-100 truncate">{label}</span>
      </div>
      <div className="px-3 py-2 space-y-1">
        <div className="flex items-center gap-1.5">
          <span className="text-cyan-400/70">Type:</span>
          <span className="text-cyan-200 font-mono text-[10px]">{connectionType}</span>
        </div>
        {connectionUrl && (
          <div className="text-[9px] text-cyan-400/50 font-mono truncate" title={connectionUrl}>
            {connectionUrl}
          </div>
        )}
      </div>
      <Handle type="source" position={Position.Right} className="!bg-cyan-500 !w-2 !h-2 !border-0" />
      <Handle type="target" position={Position.Left} className="!bg-cyan-500 !w-2 !h-2 !border-0" />
    </div>
  );
}
const DataSourceNode = memo(DataSourceNodeRaw);

// --- Expression Node ---
interface ExpressionNodeData {
  label: string;
  expressionPreview: string;
  tableCount: number;
  isDimmed: boolean;
  isHighlighted: boolean;
  [key: string]: unknown;
}

function ExpressionNodeRaw({ data }: NodeProps) {
  const { label, expressionPreview, tableCount, isDimmed, isHighlighted } =
    data as ExpressionNodeData;
  const opacity = isDimmed ? "opacity-20" : "opacity-100";
  const ring = isHighlighted ? "ring-2 ring-violet-400/70 shadow-lg shadow-violet-500/20" : "";

  return (
    <div
      className={`rounded-lg border border-violet-700/60 bg-violet-950/80 backdrop-blur-sm
        min-w-[180px] max-w-[240px] text-[11px] shadow-xl transition-all duration-200 ${opacity} ${ring}`}
    >
      <div className="px-3 py-2 rounded-t-lg border-b border-violet-700/40 bg-violet-900/60 flex items-center gap-2">
        <svg className="w-4 h-4 text-violet-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 9l3 3-3 3m5 0h3M5 20h14a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
        <span className="font-semibold text-violet-100 truncate">{label}</span>
      </div>
      <div className="px-3 py-2 space-y-1">
        <div className="text-[9px] text-violet-300/60 font-mono line-clamp-2">
          {expressionPreview}
        </div>
        <div className="text-[10px] text-violet-400/70">
          → {tableCount} table{tableCount !== 1 ? "s" : ""}
        </div>
      </div>
      <Handle type="target" position={Position.Left} className="!bg-violet-500 !w-2 !h-2 !border-0" />
      <Handle type="source" position={Position.Right} className="!bg-violet-500 !w-2 !h-2 !border-0" />
    </div>
  );
}
const ExpressionNode = memo(ExpressionNodeRaw);

// --- Table Group Node ---
interface TableGroupNodeData {
  label: string;
  tables: { name: string; mode: string }[];
  isDimmed: boolean;
  isHighlighted: boolean;
  [key: string]: unknown;
}

function TableGroupNodeRaw({ data }: NodeProps) {
  const { label, tables, isDimmed, isHighlighted } = data as TableGroupNodeData;
  const opacity = isDimmed ? "opacity-20" : "opacity-100";
  const ring = isHighlighted ? "ring-2 ring-blue-400/70 shadow-lg shadow-blue-500/20" : "";

  return (
    <div
      className={`rounded-lg border border-blue-700/60 bg-gray-900/95 backdrop-blur-sm
        min-w-[180px] max-w-[260px] text-[11px] shadow-xl transition-all duration-200 ${opacity} ${ring}`}
    >
      <div className="px-3 py-2 rounded-t-lg border-b border-blue-700/40 bg-blue-900/60 flex items-center justify-between gap-2">
        <span className="font-semibold text-blue-100 truncate">{label}</span>
        <span className="bg-blue-800/60 text-blue-200 px-1.5 py-0.5 rounded text-[9px] font-medium">
          {tables.length}
        </span>
      </div>
      <div className="px-2 py-1.5 max-h-[240px] overflow-y-auto">
        {tables.map((t, i) => (
          <div key={i} className="flex items-center gap-1.5 px-1.5 py-[3px] rounded hover:bg-gray-800/50">
            <span className="text-gray-300 truncate flex-1 font-mono text-[10px]">{t.name}</span>
            <span
              className={`shrink-0 px-1 py-0.5 rounded text-[8px] font-medium
                ${t.mode === "directLake" ? "bg-emerald-900/40 text-emerald-400"
                  : t.mode === "directQuery" ? "bg-blue-900/40 text-blue-400"
                  : t.mode === "import" ? "bg-amber-900/40 text-amber-400"
                  : "bg-gray-800/40 text-gray-500"}`}
            >
              {t.mode === "directLake" ? "DL" : t.mode === "directQuery" ? "DQ" : t.mode === "import" ? "IMP" : "?"}
            </span>
          </div>
        ))}
      </div>
      <Handle type="target" position={Position.Left} className="!bg-blue-500 !w-2 !h-2 !border-0" />
    </div>
  );
}
const TableGroupNode = memo(TableGroupNodeRaw);

/* ------------------------------------------------------------------ */
/*  Data source analysis helpers                                       */
/* ------------------------------------------------------------------ */

interface DataSourceInfo {
  id: string;
  name: string;
  connectionType: string;
  connectionUrl: string;
}

interface ExpressionInfo {
  id: string;
  name: string;
  expressionPreview: string;
  dataSourceId: string | null;
  tables: { name: string; mode: string }[];
}

function analyzeDataSources(
  expressions: TmdlExpression[],
  tables: TmdlTable[],
  reduceToSemantics: boolean
): { dataSources: DataSourceInfo[]; expressionInfos: ExpressionInfo[]; orphanTables: TmdlTable[] } {
  const dataSources: DataSourceInfo[] = [];
  const expressionInfos: ExpressionInfo[] = [];
  const assignedTables = new Set<string>();

  // Parse expressions to identify data sources and their connections
  for (const expr of expressions) {
    const exprText = expr.expression;
    let connectionType = "Unknown";
    let connectionUrl = "";

    if (exprText.includes("AzureStorage.DataLake")) {
      connectionType = "Azure Data Lake / OneLake";
      const urlMatch = exprText.match(/"(https?:\/\/[^"]+)"/);
      if (urlMatch) {
        connectionUrl = reduceToSemantics
          ? urlMatch[1].replace(/\/[a-f0-9-]+/g, "/***")
          : urlMatch[1];
      }
    } else if (exprText.includes("Sql.Database") || exprText.includes("Sql.Server")) {
      connectionType = "SQL Server";
      const serverMatch = exprText.match(/"([^"]+)"/);
      connectionUrl = reduceToSemantics ? "***" : (serverMatch?.[1] ?? "");
    } else if (exprText.includes("AnalysisServices.Database")) {
      connectionType = "Analysis Services";
      const serverMatch = exprText.match(/"([^"]+)"/);
      connectionUrl = reduceToSemantics ? "***" : (serverMatch?.[1] ?? "");
    } else if (exprText.includes("Lakehouse")) {
      connectionType = "Fabric Lakehouse";
      connectionUrl = reduceToSemantics ? "***" : "";
    } else if (exprText.includes("Web.Contents")) {
      connectionType = "Web API";
      const urlMatch = exprText.match(/"(https?:\/\/[^"]+)"/);
      connectionUrl = reduceToSemantics ? "***" : (urlMatch?.[1] ?? "");
    }

    // Create a data source entry for this expression
    const dsId = `ds-${expr.name}`;
    dataSources.push({
      id: dsId,
      name: reduceToSemantics ? `Source_${dataSources.length + 1}` : expr.name,
      connectionType,
      connectionUrl,
    });

    // Find tables that reference this expression
    const connectedTables = tables.filter(
      (t) => t.partition?.expressionSource === expr.name
    );

    const exprInfo: ExpressionInfo = {
      id: `expr-${expr.name}`,
      name: reduceToSemantics ? `Expression_${expressionInfos.length + 1}` : expr.name,
      expressionPreview: reduceToSemantics
        ? "[hidden]"
        : exprText.slice(0, 80) + (exprText.length > 80 ? "..." : ""),
      dataSourceId: dsId,
      tables: connectedTables.map((t, i) => ({
        name: reduceToSemantics ? `Table_${tables.indexOf(t) + 1}` : t.name,
        mode: t.partition?.mode ?? "",
      })),
    };

    for (const t of connectedTables) {
      assignedTables.add(t.name);
    }

    expressionInfos.push(exprInfo);
  }

  // Find tables not connected to any expression (calculated/import tables)
  const orphanTables = tables.filter((t) => !assignedTables.has(t.name));

  return { dataSources, expressionInfos, orphanTables };
}

/* ------------------------------------------------------------------ */
/*  Layout and build                                                   */
/* ------------------------------------------------------------------ */

function buildDataSourcesGraph(
  model: ParsedModel,
  reduceToSemantics: boolean
): { nodes: Node[]; edges: Edge[] } {
  const { dataSources, expressionInfos, orphanTables } = analyzeDataSources(
    model.expressions,
    model.tables,
    reduceToSemantics
  );

  const nodes: Node[] = [];
  const edges: Edge[] = [];

  // Layer 1: Data source nodes
  for (const ds of dataSources) {
    nodes.push({
      id: ds.id,
      type: "dataSourceNode",
      data: {
        label: ds.name,
        connectionType: ds.connectionType,
        connectionUrl: ds.connectionUrl,
        isDimmed: false,
        isHighlighted: false,
      } satisfies DataSourceNodeData,
      position: { x: 0, y: 0 },
    });
  }

  // Layer 2: Expression nodes (merged with data source since they're 1:1 in this model)
  // Actually, for clarity, we skip separate expression nodes when expression == data source
  // and instead connect data source directly to table groups.
  // But if there are multiple expressions per data source, we show them.

  // For this model, each expression IS the data source, so we create table group nodes
  // and connect data sources directly to them.

  for (const exprInfo of expressionInfos) {
    if (exprInfo.tables.length > 0) {
      const groupId = `group-${exprInfo.id}`;
      const groupLabel = reduceToSemantics
        ? `Tables (${exprInfo.tables.length})`
        : `${exprInfo.tables.length} Direct Lake Tables`;

      nodes.push({
        id: groupId,
        type: "tableGroupNode",
        data: {
          label: groupLabel,
          tables: exprInfo.tables,
          isDimmed: false,
          isHighlighted: false,
        } satisfies TableGroupNodeData,
        position: { x: 0, y: 0 },
      });

      // Edge: data source → table group
      edges.push({
        id: `edge-${exprInfo.dataSourceId}-${groupId}`,
        source: exprInfo.dataSourceId!,
        target: groupId,
        type: "default",
        animated: true,
        style: { stroke: "#8b5cf6", strokeWidth: 2 },
        markerEnd: {
          type: "arrowclosed" as const,
          color: "#8b5cf6",
          width: 16,
          height: 16,
        },
        label: reduceToSemantics ? "" : "Direct Lake",
        labelStyle: { fill: "#a78bfa", fontSize: 9, fontFamily: "monospace" },
        labelBgStyle: { fill: "#111827", fillOpacity: 0.9 },
        labelBgPadding: [4, 2] as [number, number],
      });
    }
  }

  // Layer 3: Orphan tables (calculated/import) as a separate group
  if (orphanTables.length > 0) {
    const calcTables = orphanTables.filter((t) => t.partition?.type === "calculated");
    const importTables = orphanTables.filter(
      (t) => t.partition?.type !== "calculated" && t.partition?.mode === "import"
    );
    const otherOrphans = orphanTables.filter(
      (t) => t.partition?.type !== "calculated" && t.partition?.mode !== "import"
    );

    if (calcTables.length > 0) {
      const calcGroupId = "group-calculated";
      nodes.push({
        id: calcGroupId,
        type: "tableGroupNode",
        data: {
          label: reduceToSemantics ? `Calculated (${calcTables.length})` : "Calculated Tables",
          tables: calcTables.map((t, i) => ({
            name: reduceToSemantics ? `Calc_${i + 1}` : t.name,
            mode: t.partition?.mode ?? "import",
          })),
          isDimmed: false,
          isHighlighted: false,
        } satisfies TableGroupNodeData,
        position: { x: 0, y: 0 },
      });

      // Add a "DAX Engine" source node for calculated tables
      const daxSourceId = "ds-dax-engine";
      nodes.push({
        id: daxSourceId,
        type: "dataSourceNode",
        data: {
          label: "DAX Engine",
          connectionType: "In-Memory Calculation",
          connectionUrl: "",
          isDimmed: false,
          isHighlighted: false,
        } satisfies DataSourceNodeData,
        position: { x: 0, y: 0 },
      });

      edges.push({
        id: `edge-dax-${calcGroupId}`,
        source: daxSourceId,
        target: calcGroupId,
        type: "default",
        style: { stroke: "#f59e0b", strokeWidth: 1.5, strokeDasharray: "5,5" },
        markerEnd: {
          type: "arrowclosed" as const,
          color: "#f59e0b",
          width: 14,
          height: 14,
        },
        label: reduceToSemantics ? "" : "DATATABLE / DAX",
        labelStyle: { fill: "#fbbf24", fontSize: 9, fontFamily: "monospace" },
        labelBgStyle: { fill: "#111827", fillOpacity: 0.9 },
        labelBgPadding: [4, 2] as [number, number],
      });
    }

    if (importTables.length > 0) {
      const importGroupId = "group-import";
      nodes.push({
        id: importGroupId,
        type: "tableGroupNode",
        data: {
          label: reduceToSemantics ? `Import (${importTables.length})` : "Import Tables",
          tables: importTables.map((t, i) => ({
            name: reduceToSemantics ? `Import_${i + 1}` : t.name,
            mode: "import",
          })),
          isDimmed: false,
          isHighlighted: false,
        } satisfies TableGroupNodeData,
        position: { x: 0, y: 0 },
      });
    }
  }

  // Layout with dagre LR
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({
    rankdir: "LR",
    nodesep: 60,
    ranksep: 140,
    edgesep: 30,
    marginx: 40,
    marginy: 40,
  });

  for (const node of nodes) {
    g.setNode(node.id, { width: 220, height: 120 });
  }
  for (const edge of edges) {
    g.setEdge(edge.source, edge.target);
  }

  dagre.layout(g);

  const laidOutNodes = nodes.map((node) => {
    const pos = g.node(node.id);
    return {
      ...node,
      position: { x: pos.x - 110, y: pos.y - 60 },
    };
  });

  return { nodes: laidOutNodes, edges };
}

/* ------------------------------------------------------------------ */
/*  Data Sources Diagram Component                                     */
/* ------------------------------------------------------------------ */

const nodeTypes: NodeTypes = {
  dataSourceNode: DataSourceNode,
  expressionNode: ExpressionNode,
  tableGroupNode: TableGroupNode,
};

interface DataSourcesDiagramProps {
  model: ParsedModel;
  reduceToSemantics: boolean;
}

export default function DataSourcesDiagram({
  model,
  reduceToSemantics,
}: DataSourcesDiagramProps) {
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [hasRendered, setHasRendered] = useState(false);
  const { fitView } = useReactFlow();

  useEffect(() => {
    const { nodes: laidOut, edges: laidOutEdges } = buildDataSourcesGraph(
      model,
      reduceToSemantics
    );
    setNodes(laidOut);
    setEdges(laidOutEdges);
    setHasRendered(false);
  }, [model, reduceToSemantics, setNodes, setEdges]);

  useEffect(() => {
    if (nodes.length > 0 && !hasRendered) {
      const timer = setTimeout(() => {
        fitView({ padding: 0.15, duration: 300 });
        setHasRendered(true);
        toast.success(
          `Data sources mapped — ${model.dataSourceMode} (${model.dataSourceTarget})`,
          {
            action: {
              label: "View",
              onClick: () => {
                document
                  .getElementById("data-sources")
                  ?.scrollIntoView({ behavior: "smooth" });
              },
            },
          }
        );
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [nodes, hasRendered, fitView, model.dataSourceMode, model.dataSourceTarget]);

  const handleFitView = useCallback(() => {
    fitView({ padding: 0.15, duration: 300 });
  }, [fitView]);

  return (
    <div className="w-full h-[500px] bg-gray-950 rounded-xl border border-gray-800 overflow-hidden">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.15 }}
        minZoom={0.3}
        maxZoom={2}
        proOptions={{ hideAttribution: true }}
        className="bg-gray-950"
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={20}
          size={1}
          color="#1f2937"
        />
        <Controls
          showInteractive={false}
          className="!bg-gray-900 !border-gray-700 !shadow-lg [&>button]:!bg-gray-800 [&>button]:!border-gray-700 [&>button]:!text-gray-300 [&>button:hover]:!bg-gray-700"
        />

        {/* Legend */}
        <Panel position="top-left" className="!m-3">
          <div className="bg-gray-900/95 border border-gray-700/60 rounded-lg px-3 py-2 text-[10px] space-y-1.5 backdrop-blur-sm">
            <div className="text-gray-400 font-medium mb-1">Data Pipeline</div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded bg-cyan-950/80 border border-cyan-700/60" />
              <span className="text-gray-400">Data Source</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded bg-blue-900/80 border border-blue-700/60" />
              <span className="text-gray-400">Table Group</span>
            </div>
            <div className="flex items-center gap-2 pt-1 border-t border-gray-700/50">
              <span className="w-6 h-0.5 bg-violet-500" />
              <span className="text-gray-400">Direct Lake</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-6 h-0.5 bg-amber-500" style={{ borderTop: "2px dashed #f59e0b" }} />
              <span className="text-gray-400">Calculated / DAX</span>
            </div>
          </div>
        </Panel>

        <Panel position="top-right" className="!m-3">
          <button
            onClick={handleFitView}
            className="bg-gray-900/95 border border-gray-700/60 rounded-lg px-3 py-1.5 text-xs text-gray-300 hover:bg-gray-800 hover:text-white transition-colors backdrop-blur-sm"
            title="Fit diagram to view"
          >
            Fit View
          </button>
        </Panel>
      </ReactFlow>
    </div>
  );
}
