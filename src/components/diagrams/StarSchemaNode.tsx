// src/components/diagrams/StarSchemaNode.tsx
"use client";

import { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";

export type TableRole = "fact" | "dimension" | "bridge" | "measure" | "utility";

export interface StarSchemaNodeData {
  label: string;
  role: TableRole;
  columnCount: number;
  measureCount: number;
  partitionMode: string;
  relationshipCount: number;
  isHighlighted: boolean;
  isDimmed: boolean;
  [key: string]: unknown;
}

const ROLE_STYLES: Record<
  TableRole,
  { bg: string; border: string; text: string; badge: string; badgeText: string }
> = {
  fact: {
    bg: "bg-indigo-900/80",
    border: "border-indigo-600/60",
    text: "text-indigo-100",
    badge: "bg-indigo-700/60",
    badgeText: "text-indigo-200",
  },
  dimension: {
    bg: "bg-blue-900/80",
    border: "border-blue-700/60",
    text: "text-blue-100",
    badge: "bg-blue-800/60",
    badgeText: "text-blue-200",
  },
  bridge: {
    bg: "bg-amber-900/80",
    border: "border-amber-700/60",
    text: "text-amber-100",
    badge: "bg-amber-800/60",
    badgeText: "text-amber-200",
  },
  measure: {
    bg: "bg-emerald-900/80",
    border: "border-emerald-700/60",
    text: "text-emerald-100",
    badge: "bg-emerald-800/60",
    badgeText: "text-emerald-200",
  },
  utility: {
    bg: "bg-gray-800/80",
    border: "border-gray-600/60",
    text: "text-gray-200",
    badge: "bg-gray-700/60",
    badgeText: "text-gray-300",
  },
};

const ROLE_LABELS: Record<TableRole, string> = {
  fact: "Fact",
  dimension: "Dim",
  bridge: "Bridge",
  measure: "Measures",
  utility: "Utility",
};

function StarSchemaNodeComponent({ data }: NodeProps) {
  const {
    label,
    role,
    columnCount,
    measureCount,
    partitionMode,
    isHighlighted,
    isDimmed,
  } = data as StarSchemaNodeData;

  const style = ROLE_STYLES[role];
  const isFact = role === "fact";

  const opacity = isDimmed ? "opacity-20" : "opacity-100";
  const ring = isHighlighted
    ? "ring-2 ring-blue-400/70 shadow-lg shadow-blue-500/20"
    : "";

  const sizeClass = isFact ? "min-w-[200px]" : "min-w-[160px]";

  return (
    <div
      className={`
        rounded-lg border ${style.border} bg-gray-900/95 backdrop-blur-sm
        ${sizeClass} text-[11px] shadow-xl
        transition-all duration-200 ${opacity} ${ring}
      `}
    >
      {/* Header */}
      <div
        className={`
          px-3 ${isFact ? "py-2.5" : "py-2"} rounded-t-lg border-b ${style.bg} ${style.border}
          flex items-center justify-between gap-2
        `}
      >
        <span className={`${isFact ? "font-bold text-[13px]" : "font-semibold"} truncate ${style.text}`}>
          {label}
        </span>
        <span className={`px-1.5 py-0.5 rounded text-[9px] font-medium ${style.badge} ${style.badgeText}`}>
          {ROLE_LABELS[role]}
        </span>
      </div>

      {/* Body */}
      <div className={`px-3 ${isFact ? "py-3" : "py-2"} space-y-1.5`}>
        {/* Stats row */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1">
            <svg className="w-3 h-3 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h16M4 14h16M4 18h16" />
            </svg>
            <span className="text-gray-400">{columnCount} cols</span>
          </div>
          {measureCount > 0 && (
            <div className="flex items-center gap-1">
              <svg className="w-3 h-3 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
              </svg>
              <span className="text-gray-400">{measureCount}m</span>
            </div>
          )}
        </div>

        {/* Partition mode badge */}
        <div>
          <span
            className={`
              inline-flex px-1.5 py-0.5 rounded text-[9px] font-medium
              ${partitionMode === "directLake"
                ? "bg-emerald-900/40 text-emerald-400"
                : partitionMode === "directQuery"
                ? "bg-blue-900/40 text-blue-400"
                : partitionMode === "import"
                ? "bg-amber-900/40 text-amber-400"
                : "bg-gray-800/40 text-gray-500"
              }
            `}
          >
            {partitionMode === "directLake"
              ? "Direct Lake"
              : partitionMode === "directQuery"
              ? "DirectQuery"
              : partitionMode === "import"
              ? "Import"
              : partitionMode || "—"}
          </span>
        </div>
      </div>

      {/* Handles */}
      <Handle type="target" position={Position.Top} className="!bg-indigo-500 !w-2 !h-2 !border-0" />
      <Handle type="source" position={Position.Bottom} className="!bg-indigo-500 !w-2 !h-2 !border-0" />
      <Handle type="target" position={Position.Left} id="left-target" className="!bg-indigo-500 !w-2 !h-2 !border-0" />
      <Handle type="source" position={Position.Right} id="right-source" className="!bg-indigo-500 !w-2 !h-2 !border-0" />
    </div>
  );
}

export default memo(StarSchemaNodeComponent);
