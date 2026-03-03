// src/components/diagrams/RLSWrapper.tsx
"use client";

import { ReactFlowProvider } from "@xyflow/react";
import RLSDiagram from "./RLSDiagram";
import type { ParsedModel } from "@/lib/types";

interface RLSWrapperProps {
  model: ParsedModel;
  reduceToSemantics: boolean;
}

export default function RLSWrapper({
  model,
  reduceToSemantics,
}: RLSWrapperProps) {
  return (
    <ReactFlowProvider>
      <RLSDiagram model={model} reduceToSemantics={reduceToSemantics} />
    </ReactFlowProvider>
  );
}
