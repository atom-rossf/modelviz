// src/components/diagrams/TableNode.tsx
"use client";

import { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";

export interface TableNodeColumn {
  name: string;
  dataType: string;
  isKey: boolean;
  isHidden: boolean;
}

export interface TableNodeData {
  label: string;
  columns: TableNodeColumn[];
  measureCount: number;
  partitionMode: string;
  partitionType: string;
  isHighlighted: boolean;
  isDimmed: boolean;
  [key: string]: unknown;
}

const TYPE_COLORS: Record<string, string> = {
  string: "text-emerald-400",
  int64: "text-blue-400",
  double: "text-cyan-400",
  decimal: "text-cyan-400",
  boolean: "text-amber-400",
  dateTime: "text-purple-400",
  "": "text-gray-500",
};

function getTypeColor(dt: string): string {
  return TYPE_COLORS[dt] ?? "text-gray-400";
}

function TableNodeComponent({ data }: NodeProps) {
  const {
    label,
    columns,
    measureCount,
    partitionMode,
    partitionType,
    isHighlighted,
    isDimmed,
  } = data as TableNodeData;

  const isCalculated = partitionType === "calculated";
  const headerBg = isCalculated
    ? "bg-amber-900/80 border-amber-700/60"
    : "bg-blue-900/80 border-blue-700/60";
  const headerText = isCalculated ? "text-amber-100" : "text-blue-100";

  const opacity = isDimmed ? "opacity-30" : "opacity-100";
  const ring = isHighlighted
    ? "ring-2 ring-blue-400/70 shadow-lg shadow-blue-500/20"
    : "";

  return (
    <div
      className={`
        rounded-lg border border-gray-700/80 bg-gray-900/95 backdrop-blur-sm
        min-w-[200px] max-w-[280px] text-[11px] shadow-xl
        transition-all duration-200 ${opacity} ${ring}
      `}
    >
      {/* Header */}
      <div
        className={`
          px-3 py-2 rounded-t-lg border-b ${headerBg}
          flex items-center justify-between gap-2
        `}
      >
        <span className={`font-semibold truncate ${headerText}`}>
          {label}
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          {measureCount > 0 && (
            <span className="bg-gray-800/80 text-gray-300 px-1.5 py-0.5 rounded text-[9px] font-medium">
              {measureCount}m
            </span>
          )}
          <span
            className={`
              px-1.5 py-0.5 rounded text-[9px] font-medium
              ${isCalculated
                ? "bg-amber-800/50 text-amber-300"
                : "bg-blue-800/50 text-blue-300"
              }
            `}
          >
            {partitionMode === "directLake"
              ? "DL"
              : partitionMode === "directQuery"
              ? "DQ"
              : partitionMode === "import"
              ? "IMP"
              : partitionMode ?? "?"}
          </span>
        </div>
      </div>

      {/* Columns */}
      <div className="px-1 py-1 max-h-[300px] overflow-y-auto">
        {(columns as TableNodeColumn[]).map((col, i) => (
          <div
            key={i}
            className={`
              flex items-center gap-1.5 px-2 py-[3px] rounded
              ${col.isHidden ? "opacity-50" : ""}
              hover:bg-gray-800/50
            `}
          >
            {col.isKey ? (
              <svg
                className="w-3 h-3 text-yellow-500 shrink-0"
                viewBox="0 0 24 24"
                fill="currentColor"
              >
                <path d="M12.65 10A5.99 5.99 0 007 6c-3.31 0-6 2.69-6 6s2.69 6 6 6a5.99 5.99 0 005.65-4H17v4h4v-4h2v-4H12.65zM7 14c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2z" />
              </svg>
            ) : (
              <span className="w-3 shrink-0" />
            )}
            <span className="text-gray-300 truncate flex-1 font-mono">
              {col.name}
            </span>
            <span className={`shrink-0 font-mono text-[9px] ${getTypeColor(col.dataType)}`}>
              {col.dataType || "—"}
            </span>
          </div>
        ))}
      </div>

      {/* Handles — one on each side for flexible edge routing */}
      <Handle
        type="target"
        position={Position.Top}
        className="!bg-blue-500 !w-2 !h-2 !border-0"
      />
      <Handle
        type="source"
        position={Position.Bottom}
        className="!bg-blue-500 !w-2 !h-2 !border-0"
      />
      <Handle
        type="target"
        position={Position.Left}
        id="left-target"
        className="!bg-blue-500 !w-2 !h-2 !border-0"
      />
      <Handle
        type="source"
        position={Position.Right}
        id="right-source"
        className="!bg-blue-500 !w-2 !h-2 !border-0"
      />
    </div>
  );
}

export default memo(TableNodeComponent);
