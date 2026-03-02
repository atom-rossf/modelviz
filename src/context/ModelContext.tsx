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
  aiSummary: string | null;
  setAiSummary: (summary: string | null) => void;
  aiSummaryLoading: boolean;
  setAiSummaryLoading: (loading: boolean) => void;
  clearModel: () => void;
}

const ModelContext = createContext<ModelContextValue | null>(null);

export function ModelProvider({ children }: { children: ReactNode }) {
  const [parsedModel, setParsedModel] = useState<ParsedModel | null>(null);
  const [reduceToSemantics, setReduceToSemantics] = useState(false);
  const [activeDiagramTab, setActiveDiagramTab] = useState("summary");
  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [aiSummaryLoading, setAiSummaryLoading] = useState(false);

  const clearModel = useCallback(() => {
    setParsedModel(null);
    setReduceToSemantics(false);
    setActiveDiagramTab("summary");
    setAiSummary(null);
    setAiSummaryLoading(false);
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
        aiSummary,
        setAiSummary,
        aiSummaryLoading,
        setAiSummaryLoading,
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
