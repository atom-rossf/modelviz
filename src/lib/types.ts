// src/lib/types.ts

export interface TmdlColumn {
  name: string;
  dataType: string;
  sourceColumn: string;
  isHidden: boolean;
  isNameInferred: boolean;
  formatString: string;
  summarizeBy: string;
  lineageTag: string;
  sourceLineageTag: string;
}

export interface TmdlMeasure {
  name: string;
  expression: string;
  formatString: string;
  lineageTag: string;
}

export interface TmdlPartition {
  name: string;
  type: string; // "entity" | "calculated"
  mode: string; // "directLake" | "import" | "directQuery" | "dualStorage"
  entityName: string;
  expressionSource: string;
  sourceExpression: string; // for calculated tables
}

export interface TmdlTable {
  name: string;
  lineageTag: string;
  sourceLineageTag: string;
  columns: TmdlColumn[];
  measures: TmdlMeasure[];
  partition: TmdlPartition | null;
  annotations: Record<string, string>;
}

export interface TmdlRelationship {
  id: string;
  fromTable: string;
  fromColumn: string;
  toTable: string;
  toColumn: string;
  crossFilteringBehavior: string;
  securityFilteringBehavior: string;
}

export interface TmdlExpression {
  name: string;
  expression: string;
  lineageTag: string;
  annotations: Record<string, string>;
}

export interface TmdlTablePermission {
  tableName: string;
  filterExpression: string;
}

export interface TmdlRole {
  name: string;
  modelPermission: string;
  tablePermissions: TmdlTablePermission[];
  annotations: Record<string, string>;
}

export interface TmdlModelMetadata {
  culture: string;
  defaultPowerBIDataSourceVersion: string;
  sourceQueryCulture: string;
  annotations: Record<string, string>;
  tableRefs: string[];
  roleRefs: string[];
}

export interface PlatformMetadata {
  type: string;
  displayName: string;
  logicalId: string;
}

export type DataSourceMode =
  | "Import"
  | "DirectQuery"
  | "Direct Lake"
  | "Composite/Mixed Mode"
  | "Unknown";

export type DataSourceTarget =
  | "DQ to Analysis Services"
  | "DQ to SQL Server"
  | "Direct Lake (OneLake)"
  | "Import (Embedded)"
  | "Unknown";

export interface ParsedModel {
  platform: PlatformMetadata;
  model: TmdlModelMetadata;
  tables: TmdlTable[];
  relationships: TmdlRelationship[];
  expressions: TmdlExpression[];
  roles: TmdlRole[];
  dataSourceMode: DataSourceMode;
  dataSourceTarget: DataSourceTarget;
  stats: {
    tableCount: number;
    measureCount: number;
    columnCount: number;
    relationshipCount: number;
    roleCount: number;
  };
}
