// src/components/diagrams/StarSchemaDiagram.tsx
"use client";

import { useCallback, useEffect, useState } from "react";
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
  type NodeMouseHandler,
  Panel,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import dagre from "dagre";
import { toast } from "sonner";

import type { ParsedModel, TmdlTable, TmdlRelationship } from "@/lib/types";
import StarSchemaNodeComponent, {
  type TableRole,
  type StarSchemaNodeData,
} from "./StarSchemaNode";

/* ------------------------------------------------------------------ */
/*  Table role classification                                          */
/* ------------------------------------------------------------------ */

export function classifyTableRole(
  table: TmdlTable,
  relationships: TmdlRelationship[],
  allTables: TmdlTable[]
): TableRole {
  const name = table.name;

  // Measure tables: calculated partition with mostly measures, few/no entity columns
  if (table.partition?.type === "calculated" && table.measures.length > 0) {
    return "measure";
  }

  // Utility tables: calculated partition with no measures and few columns
  if (
    table.partition?.type === "calculated" &&
    table.measures.length === 0 &&
    table.columns.length <= 5
  ) {
    return "utility";
  }

  // Count FK sides: how many times this table is on the "from" (many) side
  const fromCount = relationships.filter((r) => r.fromTable === name).length;
  // Count PK sides: how many times this table is on the "to" (one) side
  const toCount = relationships.filter((r) => r.toTable === name).length;

  // Bridge/mapping tables: on both sides of relationships, or naming heuristic
  if (fromCount > 0 && toCount > 0) {
    // If it's on the many side AND the one side, it's likely a bridge
    // unless it has very many FK relationships (then it's a fact)
    if (fromCount <= 2 && toCount >= 1) {
      return "bridge";
    }
  }

  // Fact tables: primarily on the "from" (many) side with many FK relationships
  if (fromCount >= 3) {
    return "fact";
  }

  // Tables with many columns and several FK relationships are likely facts
  if (fromCount >= 2 && table.columns.length >= 20) {
    return "fact";
  }

  // Dimension tables: primarily on the "to" (one) side
  if (toCount > 0 && fromCount === 0) {
    return "dimension";
  }

  // Default: if it has relationships at all, classify based on ratio
  if (fromCount > toCount) {
    return "fact";
  }
  if (toCount > 0) {
    return "dimension";
  }

  // No relationships at all
  if (table.measures.length > 0) {
    return "measure";
  }

  return "utility";
}

export function classifyAllTables(
  model: ParsedModel
): Map<string, TableRole> {
  const result = new Map<string, TableRole>();
  for (const table of model.tables) {
    result.set(
      table.name,
      classifyTableRole(table, model.relationships, model.tables)
    );
  }
  return result;
}

/* ------------------------------------------------------------------ */
/*  Layout                                                             */
/* ------------------------------------------------------------------ */

const NODE_WIDTH_FACT = 200;
const NODE_WIDTH_OTHER = 160;
const NODE_HEIGHT_FACT = 100;
const NODE_HEIGHT_OTHER = 80;

function layoutStarSchema(
  nodes: Node[],
  edges: Edge[]
): { nodes: Node[]; edges: Edge[] } {
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({
    rankdir: "LR",
    nodesep: 50,
    ranksep: 100,
    edgesep: 20,
    marginx: 40,
    marginy: 40,
  });

  for (const node of nodes) {
    const d = node.data as StarSchemaNodeData;
    const isFact = d.role === "fact";
    g.setNode(node.id, {
      width: isFact ? NODE_WIDTH_FACT : NODE_WIDTH_OTHER,
      height: isFact ? NODE_HEIGHT_FACT : NODE_HEIGHT_OTHER,
    });
  }

  for (const edge of edges) {
    g.setEdge(edge.source, edge.target);
  }

  dagre.layout(g);

  const laidOut = nodes.map((node) => {
    const pos = g.node(node.id);
    const d = node.data as StarSchemaNodeData;
    const isFact = d.role === "fact";
    const w = isFact ? NODE_WIDTH_FACT : NODE_WIDTH_OTHER;
    const h = isFact ? NODE_HEIGHT_FACT : NODE_HEIGHT_OTHER;
    return {
      ...node,
      position: { x: pos.x - w / 2, y: pos.y - h / 2 },
    };
  });

  return { nodes: laidOut, edges };
}

/* ------------------------------------------------------------------ */
/*  Build nodes and edges                                              */
/* ------------------------------------------------------------------ */

function buildStarSchemaGraph(
  model: ParsedModel,
  roleMap: Map<string, TableRole>,
  reduceToSemantics: boolean,
  highlightedTable: string | null
): { nodes: Node[]; edges: Edge[] } {
  const { tables, relationships } = model;

  // Build connected set for highlighting
  const connectedTables = new Set<string>();
  if (highlightedTable) {
    connectedTables.add(highlightedTable);
    for (const r of relationships) {
      if (r.fromTable === highlightedTable) connectedTables.add(r.toTable);
      if (r.toTable === highlightedTable) connectedTables.add(r.fromTable);
    }
  }

  // Counters for obfuscated names per role
  const roleCounters: Record<string, number> = {};
  const ROLE_PREFIXES: Record<TableRole, string> = {
    fact: "Fact",
    dimension: "Dim",
    bridge: "Bridge",
    measure: "Measures",
    utility: "Util",
  };

  const nodes: Node[] = tables.map((table) => {
    const role = roleMap.get(table.name) ?? "utility";
    const relCount = relationships.filter(
      (r) => r.fromTable === table.name || r.toTable === table.name
    ).length;

    let label: string;
    if (reduceToSemantics) {
      const prefix = ROLE_PREFIXES[role];
      roleCounters[role] = (roleCounters[role] ?? 0) + 1;
      label = `${prefix}_${roleCounters[role]}`;
    } else {
      label = table.name;
    }

    const isHighlighted = highlightedTable === table.name;
    const isDimmed =
      highlightedTable !== null && !connectedTables.has(table.name);

    const data: StarSchemaNodeData = {
      label,
      role,
      columnCount: table.columns.length,
      measureCount: reduceToSemantics ? 0 : table.measures.length,
      partitionMode: table.partition?.mode ?? "",
      relationshipCount: relCount,
      isHighlighted,
      isDimmed,
    };

    return {
      id: table.name,
      type: "starSchemaNode",
      data,
      position: { x: 0, y: 0 },
    };
  });

  const edges: Edge[] = relationships.map((rel) => {
    const fromRole = roleMap.get(rel.fromTable) ?? "utility";
    const isBidi = rel.crossFilteringBehavior === "bothDirections";
    const isConnected =
      highlightedTable !== null &&
      (rel.fromTable === highlightedTable || rel.toTable === highlightedTable);
    const isDimmedEdge = highlightedTable !== null && !isConnected;
    const involvesFactTable = fromRole === "fact";

    let edgeLabel = "";
    if (!reduceToSemantics) {
      edgeLabel = `${rel.fromColumn} → ${rel.toColumn}`;
    }

    return {
      id: rel.id,
      source: rel.fromTable,
      target: rel.toTable,
      label: edgeLabel,
      type: "default",
      animated: isConnected,
      style: {
        stroke: isDimmedEdge
          ? "#374151"
          : isBidi
          ? "#f59e0b"
          : isConnected
          ? "#818cf8"
          : involvesFactTable
          ? "#6366f1"
          : "#4b5563",
        strokeWidth: isDimmedEdge ? 1 : involvesFactTable ? 2 : 1,
        opacity: isDimmedEdge ? 0.15 : 1,
      },
      labelStyle: {
        fill: isDimmedEdge ? "#374151" : "#9ca3af",
        fontSize: 9,
        fontFamily: "monospace",
      },
      labelBgStyle: {
        fill: "#111827",
        fillOpacity: 0.9,
      },
      labelBgPadding: [4, 2] as [number, number],
      markerEnd: {
        type: "arrowclosed" as const,
        color: isDimmedEdge
          ? "#374151"
          : isBidi
          ? "#f59e0b"
          : isConnected
          ? "#818cf8"
          : involvesFactTable
          ? "#6366f1"
          : "#4b5563",
        width: 14,
        height: 14,
      },
    };
  });

  return { nodes, edges };
}

/* ------------------------------------------------------------------ */
/*  Star Schema Diagram Component                                      */
/* ------------------------------------------------------------------ */

const nodeTypes: NodeTypes = {
  starSchemaNode: StarSchemaNodeComponent,
};

const ROLE_COLORS_MAP: Record<TableRole, string> = {
  fact: "#312e81",
  dimension: "#1e3a5f",
  bridge: "#78350f",
  measure: "#064e3b",
  utility: "#374151",
};

interface StarSchemaDiagramProps {
  model: ParsedModel;
  reduceToSemantics: boolean;
}

export default function StarSchemaDiagram({
  model,
  reduceToSemantics,
}: StarSchemaDiagramProps) {
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [highlightedTable, setHighlightedTable] = useState<string | null>(null);
  const [hasRendered, setHasRendered] = useState(false);
  const { fitView } = useReactFlow();

  const roleMap = classifyAllTables(model);

  // Count roles for toast
  const factCount = [...roleMap.values()].filter((r) => r === "fact").length;
  const dimCount = [...roleMap.values()].filter((r) => r === "dimension").length;
  const bridgeCount = [...roleMap.values()].filter((r) => r === "bridge").length;

  const layoutAndSet = useCallback(
    (highlighted: string | null) => {
      const { nodes: rawNodes, edges: rawEdges } = buildStarSchemaGraph(
        model,
        roleMap,
        reduceToSemantics,
        highlighted
      );
      const { nodes: laidOut, edges: laidOutEdges } = layoutStarSchema(
        rawNodes,
        rawEdges
      );
      setNodes(laidOut);
      setEdges(laidOutEdges);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [model, reduceToSemantics, setNodes, setEdges]
  );

  useEffect(() => {
    layoutAndSet(null);
    setHighlightedTable(null);
    setHasRendered(false);
  }, [model, reduceToSemantics, layoutAndSet]);

  useEffect(() => {
    if (nodes.length > 0 && !hasRendered) {
      const timer = setTimeout(() => {
        fitView({ padding: 0.12, duration: 300 });
        setHasRendered(true);
        toast.success(
          `Star schema generated — ${factCount} fact, ${dimCount} dimension, ${bridgeCount} bridge`,
          {
            action: {
              label: "View",
              onClick: () => {
                document
                  .getElementById("star-schema")
                  ?.scrollIntoView({ behavior: "smooth" });
              },
            },
          }
        );
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [nodes, hasRendered, fitView, factCount, dimCount, bridgeCount]);

  const onNodeClick: NodeMouseHandler = useCallback(
    (_event, node) => {
      const newHighlight = highlightedTable === node.id ? null : node.id;
      setHighlightedTable(newHighlight);
      layoutAndSet(newHighlight);
    },
    [highlightedTable, layoutAndSet]
  );

  const onPaneClick = useCallback(() => {
    if (highlightedTable) {
      setHighlightedTable(null);
      layoutAndSet(null);
    }
  }, [highlightedTable, layoutAndSet]);

  const handleFitView = useCallback(() => {
    fitView({ padding: 0.12, duration: 300 });
  }, [fitView]);

  return (
    <div className="w-full h-[700px] bg-gray-950 rounded-xl border border-gray-800 overflow-hidden">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeClick={onNodeClick}
        onPaneClick={onPaneClick}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.12 }}
        minZoom={0.1}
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
        <MiniMap
          nodeColor={(node) => {
            const d = node.data as StarSchemaNodeData;
            return ROLE_COLORS_MAP[d.role] ?? "#374151";
          }}
          maskColor="rgba(0,0,0,0.7)"
          className="!bg-gray-900 !border-gray-700"
          pannable
          zoomable
        />

        {/* Legend */}
        <Panel position="top-left" className="!m-3">
          <div className="bg-gray-900/95 border border-gray-700/60 rounded-lg px-3 py-2 text-[10px] space-y-1.5 backdrop-blur-sm">
            <div className="text-gray-400 font-medium mb-1">Schema Roles</div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded bg-indigo-900/80 border border-indigo-600/60" />
              <span className="text-gray-400">Fact Table</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded bg-blue-900/80 border border-blue-700/60" />
              <span className="text-gray-400">Dimension</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded bg-amber-900/80 border border-amber-700/60" />
              <span className="text-gray-400">Bridge / Mapping</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded bg-emerald-900/80 border border-emerald-700/60" />
              <span className="text-gray-400">Measure Table</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded bg-gray-800/80 border border-gray-600/60" />
              <span className="text-gray-400">Utility</span>
            </div>
            <div className="flex items-center gap-2 pt-1 border-t border-gray-700/50">
              <span className="w-6 h-0.5 bg-indigo-500" style={{ strokeWidth: 2 }} />
              <span className="text-gray-400">Fact relationship</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-6 h-0.5 bg-amber-500" />
              <span className="text-gray-400">Bidirectional</span>
            </div>
            {highlightedTable && (
              <div className="pt-1 border-t border-gray-700/50">
                <span className="text-blue-400">Click pane to clear</span>
              </div>
            )}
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
