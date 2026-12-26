export type ToolMode =
  | 'select'
  | 'pan'
  | 'connect'
  | 'pen'
  | 'highlighter'
  | 'line'
  | 'arrow'
  | 'rect'
  | 'ellipse'
  | 'text'
  | 'eraser';

export type NodeKind = 'topic' | 'video' | 'photo' | 'sticky' | 'text';

export type PortSide = 'top' | 'right' | 'bottom' | 'left';

export type StickyTint = 'obsidian' | 'graphite' | 'emerald' | 'crimson' | 'amber';

export interface BoardNode {
  id: string;
  kind: NodeKind;
  x: number;
  y: number;
  width: number;
  height: number;
  title: string;
  subtitle?: string;
  body?: string;
  footTag?: string;
  icon?: 'trend' | 'video' | 'image' | 'note' | 'target' | 'layers' | 'check' | 'alert';
  tint?: StickyTint;
  mono?: boolean;
  // Media references
  mediaId?: string;
  mediaUrl?: string; // transient object URL or tradeslate-media:// or ./assets/...
  mediaName?: string;
  mediaSize?: number;
  aspectLocked?: boolean;
  fontSize?: number;
  notesOpen?: boolean;
}

export interface BoardEdge {
  id: string;
  fromNodeId: string;
  fromPort: PortSide;
  toNodeId: string;
  toPort: PortSide;
  label?: string;
  dashed?: boolean;
}

export type StrokeStyle = 'solid' | 'dashed' | 'dotted';

export interface DrawPoint {
  x: number;
  y: number;
}

export interface DrawingElement {
  id: string;
  type: 'pen' | 'highlighter' | 'line' | 'arrow' | 'rect' | 'ellipse';
  points: DrawPoint[];
  color: string;
  strokeWidth: number;
  opacity: number;
  style: StrokeStyle;
  fillOpacity?: number;
  bothArrows?: boolean;
}

export interface DrawSettings {
  color: string;
  strokeWidth: number;
  opacity: number;
  style: StrokeStyle;
  fillOpacity: number;
  bothArrows: boolean;
  smooth: boolean;
}

export interface Viewport {
  x: number;
  y: number;
  zoom: number;
}

export interface Snapshot {
  id: string;
  label: string;
  timestamp: number;
  nodeCount: number;
  edgeCount: number;
  drawingCount: number;
  nodes: BoardNode[];
  edges: BoardEdge[];
  drawings: DrawingElement[];
}

export interface TradingBoard {
  id: string;
  name: string;
  updatedAt: number;
  showDots: boolean;
  nodes: BoardNode[];
  edges: BoardEdge[];
  drawings: DrawingElement[];
  viewport: Viewport;
  snapshots: Snapshot[];
}

export interface NativeMediaResult {
  mediaId: string;
  url: string;
  fileName: string;
  size: number;
  mimeType?: string;
}

export type FloatingNoteStyle = 'agenda' | 'card';
export type FloatingNoteSize = 'compact' | 'standard' | 'tall';

export interface FloatingItem {
  id: string;
  text: string;
  highlight?: string; // optional bold suffix/time like "9:30 AM"
  icon: 'video' | 'circle';
  done?: boolean;
}

export interface FloatingSection {
  id: string;
  prefix: string;
  boldLabel: string;
  suffix: string;
  items: FloatingItem[];
}

export interface FloatingNoteConfig {
  style: FloatingNoteStyle;
  size: FloatingNoteSize;
  opacity: number;
  alwaysOnTop: boolean;
  // Style 1: Obsidian Agenda (Image 1)
  headerBold: string;
  headerMuted: string;
  sections: FloatingSection[];
  // Style 2: Frosted Card (Image 2)
  cardContext: string;
  cardEyebrow: string;
  cardTimestamp: string;
  cardTitle: string;
  cardBody: string;
  cardFooterTag: string;
}

export interface TradeSlateNativeAPI {
  isNative: boolean;
  platform: string;
  loadBoards: () => Promise<string | null>;
  saveBoards: (jsonText: string) => Promise<{ ok: boolean; updatedAt: number }>;
  saveMediaFile: (fileName: string, data: ArrayBuffer) => Promise<NativeMediaResult>;
  pickMediaFile: (kind: 'video' | 'image') => Promise<NativeMediaResult | null>;
  exportBackup: (jsonText: string, defaultName?: string) => Promise<{ canceled: boolean; filePath?: string }>;
  importBackup: () => Promise<string | null>;
  openDataFolder: () => Promise<boolean>;
  openFloatingNote?: (config: FloatingNoteConfig) => Promise<{ open: boolean }>;
  updateFloatingNote?: (config: FloatingNoteConfig) => Promise<{ open: boolean }>;
  closeFloatingNote?: () => Promise<{ open: boolean }>;
  getFloatingNoteState?: () => Promise<FloatingNoteConfig | null>;
  toggleFloatingItem?: (sectionId: string, itemId: string) => Promise<{ ok: boolean }>;
  focusMainWindow?: () => Promise<{ ok: boolean }>;
  onFloatSync?: (cb: (config: FloatingNoteConfig) => void) => () => void;
  onFloatStatus?: (cb: (status: { open: boolean }) => void) => () => void;
  onFloatItemToggled?: (cb: (payload: { sectionId: string; itemId: string }) => void) => () => void;
}

declare global {
  interface Window {
    tradeSlateNative?: TradeSlateNativeAPI;
  }
}
