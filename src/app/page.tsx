// src/app/page.tsx
"use client";

import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import JSZip from "jszip";
import { useModel } from "@/context/ModelContext";
import { parseSemanticModel } from "@/lib/tmdl-parser";

export default function HomePage() {
  const router = useRouter();
  const { setParsedModel } = useModel();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  const processFile = useCallback(
    async (file: File) => {
      if (isProcessing) return;
      setIsProcessing(true);

      try {
        if (!file.name.endsWith(".zip")) {
          toast.error("Invalid file type — only .zip archives are accepted.");
          setIsProcessing(false);
          return;
        }

        const arrayBuffer = await file.arrayBuffer();
        const zip = await JSZip.loadAsync(arrayBuffer);

        const allPaths = Object.keys(zip.files);
        const semanticModelDir = allPaths.find(
          (p) => p.includes(".SemanticModel/") && p.endsWith(".platform")
        );

        if (!semanticModelDir) {
          toast.error(
            "Invalid archive — no *.SemanticModel/ directory found. This does not appear to be a Fabric Semantic Model export."
          );
          setIsProcessing(false);
          return;
        }

        const rootPrefix = semanticModelDir.replace(".platform", "");

        const requiredFiles = [
          { path: `${rootPrefix}definition/model.tmdl`, label: "model.tmdl" },
          {
            path: `${rootPrefix}definition/relationships.tmdl`,
            label: "relationships.tmdl",
          },
        ];

        for (const req of requiredFiles) {
          if (!zip.files[req.path]) {
            toast.error(
              `Missing ${req.label} — this archive may not be a valid Semantic Model export.`
            );
            setIsProcessing(false);
            return;
          }
        }

        const tableFiles = allPaths.filter(
          (p) =>
            p.startsWith(`${rootPrefix}definition/tables/`) &&
            p.endsWith(".tmdl")
        );

        if (tableFiles.length === 0) {
          toast.error(
            "No table definitions found in definition/tables/ — this archive appears incomplete."
          );
          setIsProcessing(false);
          return;
        }

        toast.success("Archive validated ✓");

        const parsed = await parseSemanticModel(zip, rootPrefix);
        setParsedModel(parsed);

        toast.success(
          `Parsed ${parsed.stats.tableCount} tables, ${parsed.stats.measureCount} measures, ${parsed.stats.columnCount} columns`
        );
        toast.success(
          `Detected ${parsed.stats.relationshipCount} relationships`
        );
        toast.success(`Data source: ${parsed.dataSourceTarget}`);

        if (parsed.stats.roleCount > 0) {
          toast.success(
            `Found ${parsed.stats.roleCount} RLS role${parsed.stats.roleCount > 1 ? "s" : ""}: ${parsed.roles.map((r) => r.name).join(", ")}`
          );
        }

        router.push("/analyze");
      } catch (err) {
        console.error("Processing error:", err);
        toast.error(
          `Failed to process archive: ${err instanceof Error ? err.message : "Unknown error"}`
        );
      } finally {
        setIsProcessing(false);
      }
    },
    [isProcessing, setParsedModel, router]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);
      const files = e.dataTransfer.files;
      if (files.length > 0) {
        processFile(files[0]);
      }
    },
    [processFile]
  );

  const handleDragOver = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      if (!isDragging) setIsDragging(true);
    },
    [isDragging]
  );

  const handleDragLeave = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);
    },
    []
  );

  const handleFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files;
      if (files && files.length > 0) {
        processFile(files[0]);
      }
    },
    [processFile]
  );

  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-4 py-16">
      <div className="max-w-2xl w-full text-center space-y-6">
        <div className="space-y-2">
          <h1 className="text-5xl font-bold tracking-tight text-white">
            Model<span className="text-blue-500">Viz</span>
          </h1>
          <p className="text-lg text-gray-500">Semantic Model Visualizer</p>
        </div>

        <p className="text-gray-300 leading-relaxed">
          Upload a Power BI / Microsoft Fabric Semantic Model archive to
          generate interactive ERD, star schema, and data lineage diagrams.
        </p>

        <p className="text-sm text-gray-500">
          Export your semantic model from Azure DevOps or Fabric workspace as a
          .zip archive, then drop it here.
        </p>

        <div
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onClick={() => fileInputRef.current?.click()}
          className={`
            relative mt-8 border-2 border-dashed rounded-xl p-16 cursor-pointer
            transition-all duration-200 ease-in-out
            ${isDragging
              ? "border-blue-500 bg-blue-500/5 scale-[1.02]"
              : "border-gray-700 hover:border-blue-500/50 hover:bg-gray-900/50"
            }
            ${isProcessing ? "pointer-events-none opacity-60" : ""}
          `}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".zip"
            onChange={handleFileSelect}
            className="hidden"
          />

          <div className="flex flex-col items-center space-y-4">
            {isProcessing ? (
              <>
                <div className="w-10 h-10 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                <p className="text-gray-300">Processing archive...</p>
              </>
            ) : (
              <>
                <svg
                  className="w-12 h-12 text-gray-500"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.5}
                    d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
                  />
                </svg>
                <div>
                  <p className="text-gray-300">
                    Drop your{" "}
                    <span className="font-mono text-blue-400 text-sm">
                      .SemanticModel.zip
                    </span>{" "}
                    here
                  </p>
                  <p className="text-sm text-gray-500 mt-1">
                    or click to browse
                  </p>
                </div>
              </>
            )}
          </div>
        </div>

        <div className="text-left text-xs text-gray-600 space-y-1 mt-4 max-w-md mx-auto">
          <p className="font-medium text-gray-500 mb-2">
            Archive must contain:
          </p>
          <p className="font-mono">&nbsp;&nbsp;*.SemanticModel/ directory</p>
          <p className="font-mono">&nbsp;&nbsp;definition/model.tmdl</p>
          <p className="font-mono">&nbsp;&nbsp;definition/relationships.tmdl</p>
          <p className="font-mono">&nbsp;&nbsp;definition/tables/*.tmdl (at least one)</p>
        </div>
      </div>
    </main>
  );
}
