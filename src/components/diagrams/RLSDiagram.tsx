// src/components/diagrams/RLSDiagram.tsx
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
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
  Handle,
  Position,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import dagre from "dagre";
import { toast } from "sonner";

import type { ParsedModel, TmdlRole, TmdlRelationship } from "@/lib/types";

/* ------------------------------------------------------------------ */
/*  Filter propagation logic                                           */
/* ------------------------------------------------------------------ */

/**
 * Given a starting table (the one directly filtered by an RLS role),
 * walk the relationship graph to find all downstream tables that
 * receive the filter through relationship chains.
 *
 * Filter propagation rules:
 * - From the "to" (one) side, filters flow to the "from" (many) side
 *   (standard single-direction cross-filter)
 * - If crossFilteringBehavior === "bothDirections", filter flows both ways
 * - We do a BFS from the filtered table
 */
function computeFilterPropagation(
  startTable: string,
  relationships: TmdlRelationship[]
): { directlyFiltered: string; downstream: Set<string>; edges: Set<string> } {
  const downstream = new Set<string>();
  const visitedEdges = new Set<string>();
  const visited = new Set<string>();
  const queue: string[] = [startTable];
  visited.add(startTable);

  while (queue.length > 0) {
    const current = queue.shift()!;

    for (const rel of relationships) {
      // Standard filter direction: from "to" (one) side → "from" (many) side
      // If current table is on the "to" side, filter propagates to the "from" side
      if (rel.toTable === current && !visited.has(rel.fromTable)) {
        visited.add(rel.fromTable);
        downstream.add(rel.fromTable);
        visitedEdges.add(rel.id);
        queue.push(rel.fromTable);
      }

      // Bidirectional: if current table is on the "from" side, filter also goes to "to" side
      if (
        rel.crossFilteringBehavior === "bothDirections" &&
        rel.fromTable === current &&
        !visited.has(rel.toTable)
      ) {
        visited.add(rel.toTable);
        downstream.add(rel.toTable);
        visitedEdges.add(rel.id);
        queue.push(rel.toTable);
      }
    }
  }

  return { directlyFiltered: startTable, downstream, edges: visitedEdges };
}

/* ------------------------------------------------------------------ */
/*  Custom node components                                             */
/* ------------------------------------------------------------------ */

interface RoleNodeData {
  label: string;
  permission: string;
  filterExpression: string;
  targetTable: string;
  showExpression: boolean;
  [key: string]: unknown;
}

function RoleNodeComponent({ data }: { data: RoleNodeData }) {
  return (
    <div className="rounded-lg border-2 border-red-500/70 bg-red-950/80 shadow-lg shadow-red-900/30 min-w-[200px] max-w-[320px]">
      <div className="px-3 py-2 bg-red-900/60 rounded-t-md flex items-center gap-2">
        <svg className="w-4 h-4 text-red-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
          />
        </svg>
        <span className="text-sm font-semibold text-red-200 truncate">{data.label}</span>
      </div>
      <div className="px-3 py-2 space-y-1">
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] text-red-400/70 uppercase tracking-wider">Permission</span>
          <span className="text-xs text-red-300">{data.permission}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] text-red-400/70 uppercase tracking-wider">Filters</span>
          <span className="text-xs text-red-200 font-mono">{data.targetTable}</span>
        </div>
        {data.showExpression && data.filterExpression && (
          <div className="mt-1 pt-1 border-t border-red-800/50">
            <span className="text-[10px] text-red-400/70 uppercase tracking-wider block mb-0.5">
              Expression
            </span>
            <code className="text-[10px] text-red-300/80 font-mono leading-tight block break-all">
              {data.filterExpression}
            </code>
          </div>
        )}
      </div>
      <Handle type="source" position={Position.Right} className="!bg-red-500 !w-2 !h-2" />
    </div>
  );
}

interface FilteredTableNodeData {
  label: string;
  columnCount: number;
  partitionMode: string;
  filterType: "direct" | "downstream";
  [key: string]: unknown;
}

function FilteredTableNodeComponent({ data }: { data: FilteredTableNodeData }) {
  const isDirect = data.filterType === "direct";
  const borderColor = isDirect ? "border-orange-500/70" : "border-amber-600/40";
  const bgColor = isDirect ? "bg-orange-950/80" : "bg-amber-950/40";
  const headerBg = isDirect ? "bg-orange-900/60" : "bg-amber-900/30";
  const textColor = isDirect ? "text-orange-200" : "text-amber-300/80";
  const shadowColor = isDirect ? "shadow-orange-900/30" : "shadow-amber-900/10";
  const badgeColor = isDirect
    ? "bg-orange-800/60 text-orange-300 border-orange-600/50"
    : "bg-amber-800/30 text-amber-400/70 border-amber-600/30";

  return (
    <div className={`rounded-lg border-2 ${borderColor} ${bgColor} shadow-lg ${shadowColor} min-w-[160px]`}>
      <Handle type="target" position={Position.Left} className="!bg-orange-500 !w-2 !h-2" />
      <div className={`px-3 py-2 ${headerBg} rounded-t-md flex items-center justify-between gap-2`}>
        <span className={`text-sm font-semibold ${textColor} truncate`}>{data.label}</span>
        <span className={`text-[10px] px-1.5 py-0.5 rounded border ${badgeColor} shrink-0`}>
          {isDirect ? "Filtered" : "Downstream"}
        </span>
      </div>
      <div className="px-3 py-1.5 flex items-center gap-3">
        <span className="text-[10px] text-gray-400">{data.columnCount} cols</span>
        <span className="text-[10px] text-gray-500 font-mono">{data.partitionMode}</span>
      </div>
      <Handle type="source" position={Position.Right} className="!bg-orange-500 !w-2 !h-2" />
    </div>
  );
}

interface UnaffectedTableNodeData {
  label: string;
  columnCount: number;
  [key: string]: unknown;
}

function UnaffectedTableNodeComponent({ data }: { data: UnaffectedTableNodeData }) {
  return (
    <div className="rounded-lg border border-gray-700/40 bg-gray-900/40 min-w-[140px] opacity-50">
      <Handle type="target" position={Position.Left} className="!bg-gray-600 !w-2 !h-2" />
      <div className="px-3 py-2 bg-gray-800/30 rounded-t-md">
        <span className="text-xs text-gray-500 truncate block">{data.label}</span>
      </div>
      <div className="px-3 py-1 text-[10px] text-gray-600">{data.columnCount} cols</div>
      <Handle type="source" position={Position.Right} className="!bg-gray-600 !w-2 !h-2" />
    </div>
  );
}

const nodeTypes: NodeTypes = {
  roleNode: RoleNodeComponent,
  filteredTable: FilteredTableNodeComponent,
  unaffectedTable: UnaffectedTableNodeComponent,
};

/* ------------------------------------------------------------------ */
/*  Layout                                                             */
/* ------------------------------------------------------------------ */

function layoutRLSGraph(
  nodes: Node[],
  edges: Edge[]
): { nodes: Node[]; edges: Edge[] } {
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({
    rankdir: "LR",
    nodesep: 40,
    ranksep: 100,
    marginx: 40,
    marginy: 40,
  });

  for (const node of nodes) {
    const w = node.type === "roleNode" ? 280 : node.type === "filteredTable" ? 200 : 160;
    const h = node.type === "roleNode" ? 120 : 70;
    g.setNode(node.id, { width: w, height: h });
  }

  for (const edge of edges) {
    g.setEdge(edge.source, edge.target);
  }

  dagre.layout(g);

  const laidOutNodes = nodes.map((node) => {
    const pos = g.node(node.id);
    const w = node.type === "roleNode" ? 280 : node.type === "filteredTable" ? 200 : 160;
    const h = node.type === "roleNode" ? 120 : 70;
    return {
      ...node,
      position: {
        x: pos.x - w / 2,
        y: pos.y - h / 2,
      },
    };
  });

  return { nodes: laidOutNodes, edges };
}

/* ------------------------------------------------------------------ */
/*  Main component                                                     */
/* ------------------------------------------------------------------ */

interface RLSDiagramProps {
  model: ParsedModel;
  reduceToSemantics: boolean;
}

export default function RLSDiagram({ model, reduceToSemantics }: RLSDiagramProps) {
  const { fitView } = useReactFlow();
  const [toastFired, setToastFired] = useState(false);
  const [selectedRole, setSelectedRole] = useState<string | null>(null);

  // Build table index for obfuscation
  const tableIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    model.tables.forEach((t, i) => map.set(t.name, i));
    return map;
  }, [model.tables]);

  const getTableDisplayName = useCallback(
    (name: string) => {
      if (!reduceToSemantics) return name;
      const idx = tableIndexMap.get(name);
      return idx !== undefined ? `Table_${idx + 1}` : name;
    },
    [reduceToSemantics, tableIndexMap]
  );

  // Compute propagation for all roles
  const rolePropagations = useMemo(() => {
    return model.roles.map((role, roleIdx) => {
      const perms = role.tablePermissions.map((tp) => {
        const propagation = computeFilterPropagation(tp.tableName, model.relationships);
        return { ...tp, propagation };
      });
      return { role, roleIdx, perms };
    });
  }, [model.roles, model.relationships]);

  // Build nodes and edges
  const { initialNodes, initialEdges } = useMemo(() => {
    const nodes: Node[] = [];
    const edges: Edge[] = [];
    const addedTables = new Set<string>();

    // Collect all directly filtered and downstream tables across all roles
    const directlyFilteredTables = new Set<string>();
    const downstreamTables = new Set<string>();
    const propagationEdgeIds = new Set<string>();

    for (const rp of rolePropagations) {
      for (const perm of rp.perms) {
        directlyFilteredTables.add(perm.propagation.directlyFiltered);
        for (const ds of perm.propagation.downstream) {
          downstreamTables.add(ds);
        }
        for (const eid of perm.propagation.edges) {
          propagationEdgeIds.add(eid);
        }
      }
    }

    // Create role nodes
    for (const rp of rolePropagations) {
      const roleId = `role-${rp.roleIdx}`;
      const roleName = reduceToSemantics ? `Role_${rp.roleIdx + 1}` : rp.role.name;

      for (const perm of rp.perms) {
        const targetDisplay = getTableDisplayName(perm.tableName);
        const exprDisplay = reduceToSemantics ? "[hidden]" : perm.filterExpression;

        nodes.push({
          id: `${roleId}-${perm.tableName}`,
          type: "roleNode",
          position: { x: 0, y: 0 },
          data: {
            label: roleName,
            permission: rp.role.modelPermission,
            filterExpression: exprDisplay,
            targetTable: targetDisplay,
            showExpression: !reduceToSemantics,
          } satisfies RoleNodeData,
        });

        // Edge from role to directly filtered table
        edges.push({
          id: `${roleId}-to-${perm.tableName}`,
          source: `${roleId}-${perm.tableName}`,
          target: `table-${perm.tableName}`,
          type: "default",
          animated: true,
          style: { stroke: "#ef4444", strokeWidth: 2 },
          label: reduceToSemantics ? undefined : "RLS filter",
          labelStyle: { fill: "#fca5a5", fontSize: 10 },
          labelBgStyle: { fill: "#1a1a2e", fillOpacity: 0.9 },
          labelBgPadding: [4, 2] as [number, number],
        });
      }
    }

    // Create table nodes for directly filtered tables
    for (const tableName of directlyFilteredTables) {
      if (addedTables.has(tableName)) continue;
      addedTables.add(tableName);
      const table = model.tables.find((t) => t.name === tableName);
      nodes.push({
        id: `table-${tableName}`,
        type: "filteredTable",
        position: { x: 0, y: 0 },
        data: {
          label: getTableDisplayName(tableName),
          columnCount: table?.columns.length ?? 0,
          partitionMode: table?.partition?.mode ?? "—",
          filterType: "direct",
        } satisfies FilteredTableNodeData,
      });
    }

    // Create table nodes for downstream tables
    for (const tableName of downstreamTables) {
      if (addedTables.has(tableName)) continue;
      addedTables.add(tableName);
      const table = model.tables.find((t) => t.name === tableName);
      nodes.push({
        id: `table-${tableName}`,
        type: "filteredTable",
        position: { x: 0, y: 0 },
        data: {
          label: getTableDisplayName(tableName),
          columnCount: table?.columns.length ?? 0,
          partitionMode: table?.partition?.mode ?? "—",
          filterType: "downstream",
        } satisfies FilteredTableNodeData,
      });
    }

    // Create nodes for unaffected tables
    for (const table of model.tables) {
      if (addedTables.has(table.name)) continue;
      addedTables.add(table.name);
      nodes.push({
        id: `table-${table.name}`,
        type: "unaffectedTable",
        position: { x: 0, y: 0 },
        data: {
          label: getTableDisplayName(table.name),
          columnCount: table.columns.length,
        } satisfies UnaffectedTableNodeData,
      });
    }

    // Create relationship edges (filter propagation paths)
    for (const rel of model.relationships) {
      const isPropagation = propagationEdgeIds.has(rel.id);
      const isBidi = rel.crossFilteringBehavior === "bothDirections";

      edges.push({
        id: `rel-${rel.id}`,
        source: `table-${rel.toTable}`,
        target: `table-${rel.fromTable}`,
        type: "default",
        animated: isPropagation,
        style: {
          stroke: isPropagation ? "#f97316" : "#374151",
          strokeWidth: isPropagation ? 2 : 1,
          strokeDasharray: isPropagation ? undefined : "4 4",
          opacity: isPropagation ? 1 : 0.4,
        },
        markerEnd: {
          type: "arrowclosed" as const,
          color: isPropagation ? "#f97316" : "#374151",
          width: 12,
          height: 12,
        },
        label: isPropagation
          ? reduceToSemantics
            ? isBidi
              ? "bidi"
              : "filter"
            : isBidi
              ? `${rel.fromColumn} ↔ ${rel.toColumn}`
              : `${rel.toColumn} → ${rel.fromColumn}`
          : undefined,
        labelStyle: { fill: isPropagation ? "#fdba74" : "#6b7280", fontSize: 9 },
        labelBgStyle: { fill: "#0a0a1a", fillOpacity: 0.9 },
        labelBgPadding: [3, 1] as [number, number],
      });

      // For bidirectional, add reverse edge visual
      if (isBidi) {
        edges.push({
          id: `rel-${rel.id}-reverse`,
          source: `table-${rel.fromTable}`,
          target: `table-${rel.toTable}`,
          type: "default",
          animated: isPropagation,
          style: {
            stroke: isPropagation ? "#f97316" : "#374151",
            strokeWidth: isPropagation ? 1.5 : 1,
            strokeDasharray: "6 3",
            opacity: isPropagation ? 0.7 : 0.3,
          },
          markerEnd: {
            type: "arrowclosed" as const,
            color: isPropagation ? "#f97316" : "#374151",
            width: 10,
            height: 10,
          },
        });
      }
    }

    const laid = layoutRLSGraph(nodes, edges);
    return { initialNodes: laid.nodes, initialEdges: laid.edges };
  }, [model, reduceToSemantics, rolePropagations, getTableDisplayName]);

  const [nodes, setNodes, onNodesChange] = useNodesState<Node>(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(initialEdges);

  // Sync when inputs change
  useEffect(() => {
    setNodes(initialNodes);
    setEdges(initialEdges);
  }, [initialNodes, initialEdges, setNodes, setEdges]);

  // Fit view on mount
  useEffect(() => {
    const timer = setTimeout(() => {
      fitView({ padding: 0.15, duration: 400 });
    }, 100);
    return () => clearTimeout(timer);
  }, [fitView, nodes]);

  // Toast notification
  useEffect(() => {
    if (!toastFired && model.roles.length > 0) {
      const totalFiltered = new Set<string>();
      for (const rp of rolePropagations) {
        for (const perm of rp.perms) {
          totalFiltered.add(perm.propagation.directlyFiltered);
          for (const ds of perm.propagation.downstream) {
            totalFiltered.add(ds);
          }
        }
      }
      toast.success(
        `RLS visualized — ${model.roles.length} role${model.roles.length > 1 ? "s" : ""}, ${totalFiltered.size} tables affected`,
        {
          action: {
            label: "View",
            onClick: () => {
              document.getElementById("rls-roles")?.scrollIntoView({ behavior: "smooth" });
            },
          },
        }
      );
      setToastFired(true);
    }
  }, [toastFired, model.roles, rolePropagations]);

  // Node click to highlight a specific role's propagation path
  const onNodeClick: NodeMouseHandler = useCallback(
    (_event, node) => {
      if (node.type === "roleNode") {
        const roleKey = node.id; // e.g., "role-0-branches"
        const parts = roleKey.split("-");
        const roleIdx = parseInt(parts[1], 10);
        const tableName = parts.slice(2).join("-");

        if (selectedRole === roleKey) {
          // Deselect
          setSelectedRole(null);
          setNodes(initialNodes);
          setEdges(initialEdges);
          return;
        }

        setSelectedRole(roleKey);

        // Find this role's propagation
        const rp = rolePropagations[roleIdx];
        const perm = rp?.perms.find((p) => p.tableName === tableName);
        if (!perm) return;

        const affectedTables = new Set<string>([
          perm.propagation.directlyFiltered,
          ...perm.propagation.downstream,
        ]);

        // Dim unrelated nodes
        setNodes((nds) =>
          nds.map((n) => {
            if (n.id === roleKey) return { ...n, style: { ...n.style, opacity: 1 } };
            if (n.id.startsWith("table-")) {
              const tName = n.id.replace("table-", "");
              return {
                ...n,
                style: {
                  ...n.style,
                  opacity: affectedTables.has(tName) ? 1 : 0.15,
                },
              };
            }
            // Other role nodes
            return { ...n, style: { ...n.style, opacity: 0.2 } };
          })
        );

        // Highlight propagation edges
        setEdges((eds) =>
          eds.map((e) => {
            if (e.source === roleKey) return { ...e, style: { ...e.style, opacity: 1 } };
            if (e.id.startsWith("rel-")) {
              const relId = e.id.replace("rel-", "").replace("-reverse", "");
              if (perm.propagation.edges.has(relId)) {
                return { ...e, style: { ...e.style, opacity: 1 } };
              }
            }
            return { ...e, style: { ...e.style, opacity: 0.1 } };
          })
        );
      }
    },
    [selectedRole, rolePropagations, initialNodes, initialEdges, setNodes, setEdges]
  );

  // Pane click to clear selection
  const onPaneClick = useCallback(() => {
    if (selectedRole) {
      setSelectedRole(null);
      setNodes(initialNodes);
      setEdges(initialEdges);
    }
  }, [selectedRole, initialNodes, initialEdges, setNodes, setEdges]);

  if (model.roles.length === 0) {
    return (
      <div className="w-full h-[400px] bg-gray-950 rounded-xl border border-gray-800 flex items-center justify-center">
        <div className="text-center">
          <svg className="w-12 h-12 mx-auto text-gray-700 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1}
              d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
            />
          </svg>
          <p className="text-sm text-gray-500">No RLS roles defined in this model.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-[700px] bg-gray-950 rounded-xl border border-gray-800 overflow-hidden relative">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeClick={onNodeClick}
        onPaneClick={onPaneClick}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.15 }}
        minZoom={0.2}
        maxZoom={2}
        proOptions={{ hideAttribution: true }}
        className="bg-gray-950"
      >
        <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="#1e293b" />
        <Controls
          showInteractive={false}
          className="!bg-gray-900 !border-gray-700 !rounded-lg [&>button]:!bg-gray-800 [&>button]:!border-gray-700 [&>button]:!text-gray-300 [&>button:hover]:!bg-gray-700"
        />
        <MiniMap
          nodeColor={(n) => {
            if (n.type === "roleNode") return "#ef4444";
            if (n.type === "filteredTable") {
              const fd = n.data as FilteredTableNodeData;
              return fd.filterType === "direct" ? "#f97316" : "#d97706";
            }
            return "#374151";
          }}
          maskColor="rgba(0,0,0,0.7)"
          className="!bg-gray-900 !border-gray-700 !rounded-lg"
        />

        {/* Legend */}
        <Panel position="top-left" className="!m-3">
          <div className="bg-gray-900/95 border border-gray-700 rounded-lg p-3 text-xs space-y-1.5 backdrop-blur-sm">
            <p className="font-medium text-gray-300 mb-2">RLS Filter Flow</p>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-sm bg-red-500/80 border border-red-400/50" />
              <span className="text-gray-400">RLS Role</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-sm bg-orange-500/80 border border-orange-400/50" />
              <span className="text-gray-400">Directly Filtered</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-sm bg-amber-600/60 border border-amber-500/30" />
              <span className="text-gray-400">Downstream (via relationships)</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-sm bg-gray-700/40 border border-gray-600/30" />
              <span className="text-gray-400">Unaffected</span>
            </div>
            <div className="flex items-center gap-2 mt-1 pt-1 border-t border-gray-700/50">
              <div className="w-4 h-0 border-t-2 border-orange-500" />
              <span className="text-gray-400">Filter propagation</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-0 border-t border-dashed border-gray-500" />
              <span className="text-gray-400">Inactive relationship</span>
            </div>
          </div>
        </Panel>

        {/* Fit View button */}
        <Panel position="top-right" className="!m-3">
          <button
            onClick={() => fitView({ padding: 0.15, duration: 400 })}
            className="bg-gray-900/95 border border-gray-700 rounded-lg px-3 py-1.5 text-xs text-gray-300 hover:bg-gray-800 hover:text-white transition-colors backdrop-blur-sm"
          >
            Fit View
          </button>
        </Panel>
      </ReactFlow>
    </div>
  );
}
