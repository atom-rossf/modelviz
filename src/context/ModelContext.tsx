// src/context/ModelContext.tsx
"use client";

import {
  createContext,
  useContext,
  useState,
  useCallback,
  type ReactNode,
} from "react";
import type { ParsedModel } from "@/lib/types";

interface ModelContextValue {
  parsedModel: ParsedModel | null;
  setParsedModel: (model: ParsedModel | null) => void;
  reduceToSemantics: boolean;
  setReduceToSemantics: (v: boolean) => void;
  activeDiagramTab: string;
  setActiveDiagramTab: (tab: string) => void;
  clearModel: () => void;
}

const ModelContext = createContext<ModelContextValue | null>(null);

export function ModelProvider({ children }: { children: ReactNode }) {
  const [parsedModel, setParsedModel] = useState<ParsedModel | null>(null);
  const [reduceToSemantics, setReduceToSemantics] = useState(false);
  const [activeDiagramTab, setActiveDiagramTab] = useState("erd");

  const clearModel = useCallback(() => {
    setParsedModel(null);
    setReduceToSemantics(false);
    setActiveDiagramTab("erd");
  }, []);

  return (
    <ModelContext.Provider
      value={{
        parsedModel,
        setParsedModel,
        reduceToSemantics,
        setReduceToSemantics,
        activeDiagramTab,
        setActiveDiagramTab,
        clearModel,
      }}
    >
      {children}
    </ModelContext.Provider>
  );
}

export function useModel(): ModelContextValue {
  const ctx = useContext(ModelContext);
  if (!ctx) {
    throw new Error("useModel must be used within a ModelProvider");
  }
  return ctx;
}
