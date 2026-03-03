// src/components/diagrams/StarSchemaWrapper.tsx
"use client";

import { ReactFlowProvider } from "@xyflow/react";
import StarSchemaDiagram from "./StarSchemaDiagram";
import type { ParsedModel } from "@/lib/types";

interface StarSchemaWrapperProps {
  model: ParsedModel;
  reduceToSemantics: boolean;
}

export default function StarSchemaWrapper({
  model,
  reduceToSemantics,
}: StarSchemaWrapperProps) {
  return (
    <ReactFlowProvider>
      <StarSchemaDiagram model={model} reduceToSemantics={reduceToSemantics} />
    </ReactFlowProvider>
  );
}
