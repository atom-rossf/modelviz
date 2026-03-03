// src/components/diagrams/DataSourcesWrapper.tsx
"use client";

import { ReactFlowProvider } from "@xyflow/react";
import DataSourcesDiagram from "./DataSourcesDiagram";
import type { ParsedModel } from "@/lib/types";

interface DataSourcesWrapperProps {
  model: ParsedModel;
  reduceToSemantics: boolean;
}

export default function DataSourcesWrapper({
  model,
  reduceToSemantics,
}: DataSourcesWrapperProps) {
  return (
    <ReactFlowProvider>
      <DataSourcesDiagram model={model} reduceToSemantics={reduceToSemantics} />
    </ReactFlowProvider>
  );
}
