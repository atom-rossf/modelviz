// src/components/diagrams/ERDDiagram.tsx
"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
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

import type { ParsedModel, TmdlRelationship } from "@/lib/types";
import TableNodeComponent, { type TableNodeData, type TableNodeColumn } from "./TableNode";

/* ------------------------------------------------------------------ */
/*  dagre layout                                                       */
/* ------------------------------------------------------------------ */

const NODE_WIDTH = 240;
const NODE_BASE_HEIGHT = 48; // header
const ROW_HEIGHT = 20;
const MAX_VISIBLE_ROWS = 15;

function estimateNodeHeight(columnCount: number): number {
  const rows = Math.min(columnCount, MAX_VISIBLE_ROWS);
  return NODE_BASE_HEIGHT + rows * ROW_HEIGHT + 12; // 12px padding
}

function layoutGraph(
  nodes: Node[],
  edges: Edge[],
  direction: "TB" | "LR" = "TB"
): { nodes: Node[]; edges: Edge[] } {
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({
    rankdir: direction,
    nodesep: 60,
    ranksep: 80,
    edgesep: 30,
    marginx: 40,
    marginy: 40,
  });

  for (const node of nodes) {
    const colCount = (node.data as TableNodeData).columns.length;
    g.setNode(node.id, {
      width: NODE_WIDTH,
      height: estimateNodeHeight(colCount),
    });
  }

  for (const edge of edges) {
    g.setEdge(edge.source, edge.target);
  }

  dagre.layout(g);

  const laidOut = nodes.map((node) => {
    const pos = g.node(node.id);
    return {
      ...node,
      position: {
        x: pos.x - NODE_WIDTH / 2,
        y: pos.y - estimateNodeHeight((node.data as TableNodeData).columns.length) / 2,
      },
    };
  });

  return { nodes: laidOut, edges };
}

/* ------------------------------------------------------------------ */
/*  Build nodes and edges from parsed model                            */
/* ------------------------------------------------------------------ */

function buildKeySet(relationships: TmdlRelationship[]): Set<string> {
  const keys = new Set<string>();
  for (const r of relationships) {
    keys.add(`${r.fromTable}::${r.fromColumn}`);
    keys.add(`${r.toTable}::${r.toColumn}`);
  }
  return keys;
}

function buildNodesAndEdges(
  model: ParsedModel,
  reduceToSemantics: boolean,
  highlightedTable: string | null
): { nodes: Node[]; edges: Edge[] } {
  const { tables, relationships } = model;
  const keySet = buildKeySet(relationships);

  // Determine which tables are connected to the highlighted table
  const connectedTables = new Set<string>();
  if (highlightedTable) {
    connectedTables.add(highlightedTable);
    for (const r of relationships) {
      if (r.fromTable === highlightedTable) connectedTables.add(r.toTable);
      if (r.toTable === highlightedTable) connectedTables.add(r.fromTable);
    }
  }

  const nodes: Node[] = tables.map((table, tIdx) => {
    const label = reduceToSemantics ? `Table_${tIdx + 1}` : table.name;

    const columns: TableNodeColumn[] = table.columns.map((col, cIdx) => ({
      name: reduceToSemantics ? `col_${cIdx + 1}` : col.name,
      dataType: col.dataType,
      isKey: keySet.has(`${table.name}::${col.name}`),
      isHidden: col.isHidden,
    }));

    const isHighlighted = highlightedTable === table.name;
    const isDimmed = highlightedTable !== null && !connectedTables.has(table.name);

    const data: TableNodeData = {
      label,
      columns,
      measureCount: reduceToSemantics ? 0 : table.measures.length,
      partitionMode: table.partition?.mode ?? "",
      partitionType: table.partition?.type ?? "",
      isHighlighted,
      isDimmed,
    };

    return {
      id: table.name,
      type: "tableNode",
      data,
      position: { x: 0, y: 0 },
    };
  });

  const edges: Edge[] = relationships.map((rel) => {
    const isBidi = rel.crossFilteringBehavior === "bothDirections";
    const isConnected =
      highlightedTable !== null &&
      (rel.fromTable === highlightedTable || rel.toTable === highlightedTable);
    const isDimmedEdge = highlightedTable !== null && !isConnected;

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
          ? "#3b82f6"
          : "#6b7280",
        strokeWidth: isConnected ? 2 : 1,
        opacity: isDimmedEdge ? 0.2 : 1,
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
          ? "#3b82f6"
          : "#6b7280",
        width: 16,
        height: 16,
      },
    };
  });

  return { nodes, edges };
}

/* ------------------------------------------------------------------ */
/*  ERD Diagram Component                                              */
/* ------------------------------------------------------------------ */

const nodeTypes: NodeTypes = {
  tableNode: TableNodeComponent,
};

interface ERDDiagramProps {
  model: ParsedModel;
  reduceToSemantics: boolean;
}

export default function ERDDiagram({ model, reduceToSemantics }: ERDDiagramProps) {
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [highlightedTable, setHighlightedTable] = useState<string | null>(null);
  const [hasRendered, setHasRendered] = useState(false);
  const { fitView } = useReactFlow();

  // Build and layout the graph
  const layoutAndSet = useCallback(
    (highlighted: string | null) => {
      const { nodes: rawNodes, edges: rawEdges } = buildNodesAndEdges(
        model,
        reduceToSemantics,
        highlighted
      );
      const { nodes: laidOut, edges: laidOutEdges } = layoutGraph(rawNodes, rawEdges, "TB");
      setNodes(laidOut);
      setEdges(laidOutEdges);
    },
    [model, reduceToSemantics, setNodes, setEdges]
  );

  // Initial layout
  useEffect(() => {
    layoutAndSet(null);
    setHighlightedTable(null);
    setHasRendered(false);
  }, [model, reduceToSemantics, layoutAndSet]);

  // Fit view after initial render
  useEffect(() => {
    if (nodes.length > 0 && !hasRendered) {
      const timer = setTimeout(() => {
        fitView({ padding: 0.1, duration: 300 });
        setHasRendered(true);
        toast.success(
          `ERD generated — ${model.stats.tableCount} tables, ${model.stats.relationshipCount} relationships`,
          {
            action: {
              label: "View",
              onClick: () => {
                document.getElementById("erd")?.scrollIntoView({ behavior: "smooth" });
              },
            },
          }
        );
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [nodes, hasRendered, fitView, model.stats.tableCount, model.stats.relationshipCount]);

  // Node click handler — toggle highlight
  const onNodeClick: NodeMouseHandler = useCallback(
    (_event, node) => {
      const newHighlight = highlightedTable === node.id ? null : node.id;
      setHighlightedTable(newHighlight);
      layoutAndSet(newHighlight);
    },
    [highlightedTable, layoutAndSet]
  );

  // Click on pane to clear highlight
  const onPaneClick = useCallback(() => {
    if (highlightedTable) {
      setHighlightedTable(null);
      layoutAndSet(null);
    }
  }, [highlightedTable, layoutAndSet]);

  // Fit view button
  const handleFitView = useCallback(() => {
    fitView({ padding: 0.1, duration: 300 });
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
        fitViewOptions={{ padding: 0.1 }}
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
            const d = node.data as TableNodeData;
            return d.partitionType === "calculated" ? "#92400e" : "#1e3a5f";
          }}
          maskColor="rgba(0,0,0,0.7)"
          className="!bg-gray-900 !border-gray-700"
          pannable
          zoomable
        />

        {/* Legend panel */}
        <Panel position="top-left" className="!m-3">
          <div className="bg-gray-900/95 border border-gray-700/60 rounded-lg px-3 py-2 text-[10px] space-y-1.5 backdrop-blur-sm">
            <div className="text-gray-400 font-medium mb-1">Legend</div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded bg-blue-900/80 border border-blue-700/60" />
              <span className="text-gray-400">Entity / Direct Lake</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded bg-amber-900/80 border border-amber-700/60" />
              <span className="text-gray-400">Calculated / Import</span>
            </div>
            <div className="flex items-center gap-2">
              <svg className="w-3 h-3 text-yellow-500" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12.65 10A5.99 5.99 0 007 6c-3.31 0-6 2.69-6 6s2.69 6 6 6a5.99 5.99 0 005.65-4H17v4h4v-4h2v-4H12.65zM7 14c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2z" />
              </svg>
              <span className="text-gray-400">Relationship key</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-6 h-0.5 bg-amber-500" />
              <span className="text-gray-400">Bidirectional filter</span>
            </div>
            {highlightedTable && (
              <div className="pt-1 border-t border-gray-700/50">
                <span className="text-blue-400">Click pane to clear</span>
              </div>
            )}
          </div>
        </Panel>

        {/* Fit view button */}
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
