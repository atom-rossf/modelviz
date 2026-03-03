// src/components/diagrams/ERDWrapper.tsx
"use client";

import { ReactFlowProvider } from "@xyflow/react";
import ERDDiagram from "./ERDDiagram";
import type { ParsedModel } from "@/lib/types";

interface ERDWrapperProps {
  model: ParsedModel;
  reduceToSemantics: boolean;
}

export default function ERDWrapper({ model, reduceToSemantics }: ERDWrapperProps) {
  return (
    <ReactFlowProvider>
      <ERDDiagram model={model} reduceToSemantics={reduceToSemantics} />
    </ReactFlowProvider>
  );
}
