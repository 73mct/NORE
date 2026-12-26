import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  MousePointer2,
  Hand,
  GitBranch,
  PenTool,
  Highlighter,
  Minus,
  ArrowUpRight,
  Square,
  Circle,
  Type,
  Eraser,
  Video,
  Image as ImageIcon,
  StickyNote,
  Plus,
  History,
  Undo2,
  Redo2,
  Save,
  ChevronDown,
  Grid3X3,
  FolderOpen,
  Download,
  Upload,
  Maximize,
  Minimize2,
  X,
  Check,
  Trash2,
  Copy,
  Map as MapIcon,
  Layers,
  PictureInPicture2,
} from 'lucide-react';
import type {
  BoardEdge,
  BoardNode,
  DrawPoint,
  DrawSettings,
  DrawingElement,
  FloatingNoteConfig,
  NodeKind,
  PortSide,
  ToolMode,
  TradingBoard,
} from './types';
import { createInitialBoards } from './seed';
import {
  buildSmoothPath,
  getEdgeBezier,
  getNearestPort,
  getPortPoint,
  getStrokeDasharray,
  uid,
} from './geometry';
import {
  exportBoardsBackup,
  isNativeDesktop,
  loadBoardsFromStorage,
  saveBoardsToStorage,
  saveMediaBlob,
} from './storage';
import { NodeCard } from './components/NodeCard';
import { DrawingStyleBar } from './components/DrawingStyleBar';
import { FloatingNoteStudio } from './components/FloatingNoteStudio';
import { FloatingNoteView, createDefaultFloatingNote } from './components/FloatingNoteView';

type InteractionState =
  | { kind: 'idle' }
  | { kind: 'pan'; startX: number; startY: number; origX: number; origY: number }
  | { kind: 'drag-node'; startX: number; startY: number; nodeStarts: { id: string; x: number; y: number }[] }
  | { kind: 'resize-node'; nodeId: string; startX: number; startY: number; origW: number; origH: number }
  | { kind: 'connect'; fromNodeId: string; fromPort: PortSide; curX: number; curY: number }
  | { kind: 'draw'; element: DrawingElement }
  | { kind: 'erase' };

const DRAWING_TOOLS: ToolMode[] = ['pen', 'highlighter', 'line', 'arrow', 'rect', 'ellipse'];

export function App() {
  const [boards, setBoards] = useState<TradingBoard[]>(() => createInitialBoards());
  const [activeBoardId, setActiveBoardId] = useState<string>('board-market-structure');
  const [loaded, setLoaded] = useState(false);

  const [tool, setTool] = useState<ToolMode>('select');
  const [drawSettings, setDrawSettings] = useState<DrawSettings>({
    color: '#f4f4f5',
    strokeWidth: 2,
    opacity: 0.95,
    style: 'solid',
    fillOpacity: 0.08,
    bothArrows: false,
    smooth: true,
  });

  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([]);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [spacePressed, setSpacePressed] = useState(false);

  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [boardsMenuOpen, setBoardsMenuOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [showMinimap, setShowMinimap] = useState(false);
  const [lightboxNode, setLightboxNode] = useState<BoardNode | null>(null);

  // Floating Desktop Note state (Style 1 Obsidian Agenda / Style 2 Frosted Card)
  const [floatStudioOpen, setFloatStudioOpen] = useState(false);
  const [floatOpenOutside, setFloatOpenOutside] = useState(false);
  const [browserFloatPos, setBrowserFloatPos] = useState<{ x: number; y: number }>({ x: 88, y: 84 });
  const floatDragRef = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);
  const [floatConfig, setFloatConfig] = useState<FloatingNoteConfig>(() => {
    try {
      const raw = localStorage.getItem('app73_floating_note_v1');
      if (raw) return JSON.parse(raw) as FloatingNoteConfig;
    } catch {
      // ignore
    }
    return createDefaultFloatingNote();
  });

  useEffect(() => {
    try {
      localStorage.setItem('app73_floating_note_v1', JSON.stringify(floatConfig));
    } catch {
      // ignore
    }
    if (floatOpenOutside && window.tradeSlateNative?.updateFloatingNote) {
      window.tradeSlateNative.updateFloatingNote(floatConfig);
    }
  }, [floatConfig, floatOpenOutside]);

  useEffect(() => {
    const unsubStatus = window.tradeSlateNative?.onFloatStatus?.((st) => {
      setFloatOpenOutside(st.open);
    });
    const unsubToggle = window.tradeSlateNative?.onFloatItemToggled?.(({ sectionId, itemId }) => {
      setFloatConfig((prev) => ({
        ...prev,
        sections: prev.sections.map((sec) =>
          sec.id === sectionId
            ? {
                ...sec,
                items: sec.items.map((it) => (it.id === itemId ? { ...it, done: !it.done } : it)),
              }
            : sec
        ),
      }));
    });
    return () => {
      unsubStatus?.();
      unsubToggle?.();
    };
  }, []);

  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'dirty'>('saved');
  const [toast, setToast] = useState<string | null>(null);

  const [undoStack, setUndoStack] = useState<{ nodes: BoardNode[]; edges: BoardEdge[]; drawings: DrawingElement[] }[]>([]);
  const [redoStack, setRedoStack] = useState<{ nodes: BoardNode[]; edges: BoardEdge[]; drawings: DrawingElement[] }[]>([]);

  const [liveEdgePreview, setLiveEdgePreview] = useState<{
    fromNodeId: string;
    fromPort: PortSide;
    curX: number;
    curY: number;
  } | null>(null);
  const [liveDrawing, setLiveDrawing] = useState<DrawingElement | null>(null);

  const interactionRef = useRef<InteractionState>({ kind: 'idle' });
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const activeBoard = useMemo(
    () => boards.find((b) => b.id === activeBoardId) || boards[0],
    [boards, activeBoardId]
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2400);
  }, []);

  // Load saved boards from Electron FS or IndexedDB/localStorage on launch
  useEffect(() => {
    let mounted = true;
    loadBoardsFromStorage().then((saved) => {
      if (!mounted) return;
      if (saved && saved.length > 0) {
        setBoards(saved);
        setActiveBoardId(saved[0].id);
      }
      setLoaded(true);
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Auto-save debounce
  useEffect(() => {
    if (!loaded) return;
    setSaveState('dirty');
    const timer = window.setTimeout(async () => {
      setSaveState('saving');
      await saveBoardsToStorage(boards);
      setSaveState('saved');
    }, 650);
    return () => window.clearTimeout(timer);
  }, [boards, loaded]);

  const updateActiveBoard = useCallback(
    (updater: (board: TradingBoard) => TradingBoard) => {
      setBoards((prev) =>
        prev.map((b) => (b.id === activeBoard.id ? { ...updater(b), updatedAt: Date.now() } : b))
      );
    },
    [activeBoard.id]
  );

  const pushHistory = useCallback(() => {
    setUndoStack((prev) => [
      ...prev.slice(-39),
      {
        nodes: structuredClone(activeBoard.nodes),
        edges: structuredClone(activeBoard.edges),
        drawings: structuredClone(activeBoard.drawings),
      },
    ]);
    setRedoStack([]);
  }, [activeBoard.nodes, activeBoard.edges, activeBoard.drawings]);

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setRedoStack((r) => [
        ...r,
        {
          nodes: structuredClone(activeBoard.nodes),
          edges: structuredClone(activeBoard.edges),
          drawings: structuredClone(activeBoard.drawings),
        },
      ]);
      updateActiveBoard((b) => ({
        ...b,
        nodes: last.nodes,
        edges: last.edges,
        drawings: last.drawings,
      }));
      return prev.slice(0, -1);
    });
  }, [activeBoard.nodes, activeBoard.edges, activeBoard.drawings, updateActiveBoard]);

  const handleRedo = useCallback(() => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const next = prev[prev.length - 1];
      setUndoStack((u) => [
        ...u,
        {
          nodes: structuredClone(activeBoard.nodes),
          edges: structuredClone(activeBoard.edges),
          drawings: structuredClone(activeBoard.drawings),
        },
      ]);
      updateActiveBoard((b) => ({
        ...b,
        nodes: next.nodes,
        edges: next.edges,
        drawings: next.drawings,
      }));
      return prev.slice(0, -1);
    });
  }, [activeBoard.nodes, activeBoard.edges, activeBoard.drawings, updateActiveBoard]);

  const clientToWorld = useCallback(
    (clientX: number, clientY: number): DrawPoint => {
      const rect = viewportRef.current?.getBoundingClientRect();
      if (!rect) return { x: clientX, y: clientY };
      return {
        x: (clientX - rect.left - activeBoard.viewport.x) / activeBoard.viewport.zoom,
        y: (clientY - rect.top - activeBoard.viewport.y) / activeBoard.viewport.zoom,
      };
    },
    [activeBoard.viewport]
  );

  const getViewportCenterWorld = useCallback((): DrawPoint => {
    const rect = viewportRef.current?.getBoundingClientRect();
    const w = rect ? rect.width : 1200;
    const h = rect ? rect.height : 700;
    return {
      x: (w / 2 - activeBoard.viewport.x) / activeBoard.viewport.zoom,
      y: (h / 2 - activeBoard.viewport.y) / activeBoard.viewport.zoom,
    };
  }, [activeBoard.viewport]);

  // Add new cards cleanly
  const addNode = useCallback(
    (kind: NodeKind, pos?: DrawPoint, extra?: Partial<BoardNode>) => {
      pushHistory();
      const center = pos || getViewportCenterWorld();
      const defaults: Record<NodeKind, Partial<BoardNode>> = {
        video: {
          width: 340,
          height: 318,
          title: 'New Video Explanation',
          subtitle: 'Short setup breakdown',
          body: '',
          icon: 'video',
          notesOpen: true,
        },
        photo: {
          width: 320,
          height: 224,
          title: 'Chart Example',
          subtitle: 'Screenshot reference',
          icon: 'image',
        },
        sticky: {
          width: 280,
          height: 162,
          title: 'Trading Note',
          subtitle: 'Key rules',
          body: '',
          tint: 'obsidian',
          mono: false,
          icon: 'note',
        },
        topic: {
          width: 216,
          height: 66,
          title: 'New Concept',
          subtitle: 'Core idea',
          icon: 'trend',
        },
        text: {
          width: 100,
          height: 28,
          title: 'HH / HL',
          fontSize: 14,
        },
      };

      const d = defaults[kind];
      const newNode: BoardNode = {
        id: uid('node'),
        kind,
        x: Math.round(center.x - (d.width || 220) / 2),
        y: Math.round(center.y - (d.height || 100) / 2),
        width: d.width || 260,
        height: d.height || 140,
        title: d.title || 'Untitled',
        ...d,
        ...extra,
      };

      updateActiveBoard((b) => ({
        ...b,
        nodes: [...b.nodes, newNode],
      }));
      setSelectedNodeIds([newNode.id]);
      setSelectedEdgeId(null);
      setQuickAddOpen(false);
      setTool('select');
      return newNode;
    },
    [getViewportCenterWorld, pushHistory, updateActiveBoard]
  );

  const handleUpdateNode = useCallback(
    (nodeId: string, patch: Partial<BoardNode>) => {
      updateActiveBoard((b) => ({
        ...b,
        nodes: b.nodes.map((n) => (n.id === nodeId ? { ...n, ...patch } : n)),
      }));
    },
    [updateActiveBoard]
  );

  const handleDeleteNode = useCallback(
    (nodeId: string) => {
      pushHistory();
      updateActiveBoard((b) => ({
        ...b,
        nodes: b.nodes.filter((n) => n.id !== nodeId),
        edges: b.edges.filter((e) => e.fromNodeId !== nodeId && e.toNodeId !== nodeId),
      }));
      setSelectedNodeIds((prev) => prev.filter((id) => id !== nodeId));
    },
    [pushHistory, updateActiveBoard]
  );

  const handleDuplicateNode = useCallback(
    (nodeId: string) => {
      const target = activeBoard.nodes.find((n) => n.id === nodeId);
      if (!target) return;
      pushHistory();
      const copy: BoardNode = {
        ...structuredClone(target),
        id: uid('node'),
        x: target.x + 28,
        y: target.y + 28,
      };
      updateActiveBoard((b) => ({
        ...b,
        nodes: [...b.nodes, copy],
      }));
      setSelectedNodeIds([copy.id]);
    },
    [activeBoard.nodes, pushHistory, updateActiveBoard]
  );

  const handleUploadMedia = useCallback(
    async (nodeId: string, kind: 'video' | 'image', file?: File) => {
      try {
        if (!file && window.tradeSlateNative?.isNative) {
          const picked = await window.tradeSlateNative.pickMediaFile(kind);
          if (!picked) return;
          handleUpdateNode(nodeId, {
            mediaId: picked.mediaId,
            mediaUrl: picked.url,
            mediaName: picked.fileName,
            mediaSize: picked.size,
            footTag: kind === 'video' ? picked.fileName : undefined,
          });
          showToast(`Saved ${picked.fileName} locally`);
          return;
        }
        if (!file) return;
        const stored = await saveMediaBlob(file);
        handleUpdateNode(nodeId, {
          mediaId: stored.mediaId,
          mediaUrl: stored.url,
          mediaName: stored.fileName,
          mediaSize: stored.size,
          footTag: kind === 'video' ? stored.fileName : undefined,
        });
        showToast(`Loaded ${stored.fileName}`);
      } catch {
        showToast('Could not load media file');
      }
    },
    [handleUpdateNode, showToast]
  );

  // Drop video or image directly onto the infinite canvas
  const handleCanvasDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length === 0) return;

    const basePos = clientToWorld(e.clientX, e.clientY);
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      const pos = { x: basePos.x + i * 32, y: basePos.y + i * 32 };
      if (f.type.startsWith('video/')) {
        const stored = await saveMediaBlob(f);
        addNode('video', pos, {
          title: f.name.replace(/\.[^/.]+$/, ''),
          mediaId: stored.mediaId,
          mediaUrl: stored.url,
          mediaName: stored.fileName,
          mediaSize: stored.size,
          footTag: stored.fileName,
        });
        showToast(`Added video: ${f.name}`);
      } else if (f.type.startsWith('image/')) {
        const stored = await saveMediaBlob(f);
        addNode('photo', pos, {
          title: f.name.replace(/\.[^/.]+$/, ''),
          mediaId: stored.mediaId,
          mediaUrl: stored.url,
          mediaName: stored.fileName,
          mediaSize: stored.size,
        });
        showToast(`Added image: ${f.name}`);
      }
    }
  };

  // Manual Save & Snapshot
  const handleSaveNow = async () => {
    setSaveState('saving');
    await saveBoardsToStorage(boards);
    setSaveState('saved');
    showToast(isNativeDesktop() ? 'Saved to PC disk' : 'Board saved locally');
  };

  const handleCreateSnapshot = () => {
    const snap = {
      id: uid('snap'),
      label: `Snapshot ${activeBoard.snapshots.length + 1}`,
      timestamp: Date.now(),
      nodeCount: activeBoard.nodes.length,
      edgeCount: activeBoard.edges.length,
      drawingCount: activeBoard.drawings.length,
      nodes: structuredClone(activeBoard.nodes),
      edges: structuredClone(activeBoard.edges),
      drawings: structuredClone(activeBoard.drawings),
    };
    updateActiveBoard((b) => ({
      ...b,
      snapshots: [snap, ...b.snapshots].slice(0, 20),
    }));
    showToast('Snapshot saved to History');
  };

  const handleCreateBoard = () => {
    const newBoard: TradingBoard = {
      id: uid('board'),
      name: `Playbook ${boards.length + 1}`,
      updatedAt: Date.now(),
      showDots: false,
      viewport: { x: 80, y: 60, zoom: 1 },
      snapshots: [],
      nodes: [
        {
          id: uid('node'),
          kind: 'video',
          x: 220,
          y: 160,
          width: 340,
          height: 318,
          title: 'Setup Title',
          subtitle: 'Short video explanation',
          icon: 'video',
          notesOpen: true,
        },
        {
          id: uid('node'),
          kind: 'sticky',
          x: 620,
          y: 190,
          width: 280,
          height: 165,
          title: 'Rules & Confluence',
          subtitle: 'Glassy black note',
          body: '• Write entry trigger\n• Mark invalidation\n• Attach chart examples next to video',
          tint: 'obsidian',
          mono: true,
          icon: 'note',
        },
      ],
      edges: [],
      drawings: [],
    };
    setBoards((prev) => [...prev, newBoard]);
    setActiveBoardId(newBoard.id);
    setBoardsMenuOpen(false);
    setSelectedNodeIds([]);
    setSelectedEdgeId(null);
    showToast(`Created "${newBoard.name}"`);
  };

  const handleDeleteBoard = (id: string) => {
    if (boards.length <= 1) {
      showToast('At least one board is required');
      return;
    }
    const remaining = boards.filter((b) => b.id !== id);
    setBoards(remaining);
    if (activeBoardId === id) {
      setActiveBoardId(remaining[0].id);
    }
    showToast('Board removed');
  };

  // Pointer interactions on the infinite canvas
  const handleViewportPointerDown = (e: React.PointerEvent) => {
    setQuickAddOpen(false);
    setBoardsMenuOpen(false);

    // Ignore clicks originating inside node UI elements handled elsewhere
    if ((e.target as HTMLElement).closest('.board-node, .text-node, .edge-label-pill')) {
      return;
    }

    const isMiddleMouse = e.button === 1;
    if (isMiddleMouse || tool === 'pan' || spacePressed) {
      interactionRef.current = {
        kind: 'pan',
        startX: e.clientX,
        startY: e.clientY,
        origX: activeBoard.viewport.x,
        origY: activeBoard.viewport.y,
      };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }

    const pt = clientToWorld(e.clientX, e.clientY);

    if (tool === 'text') {
      addNode('text', { x: pt.x + 50, y: pt.y + 14 });
      return;
    }

    if (tool === 'eraser') {
      interactionRef.current = { kind: 'erase' };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }

    if (DRAWING_TOOLS.includes(tool)) {
      const element: DrawingElement = {
        id: uid('draw'),
        type: tool as DrawingElement['type'],
        points: [pt],
        color: drawSettings.color,
        strokeWidth: tool === 'highlighter' ? Math.max(12, drawSettings.strokeWidth * 3) : drawSettings.strokeWidth,
        opacity: tool === 'highlighter' ? Math.min(0.32, drawSettings.opacity) : drawSettings.opacity,
        style: tool === 'highlighter' ? 'solid' : drawSettings.style,
        fillOpacity: tool === 'rect' || tool === 'ellipse' ? drawSettings.fillOpacity : 0,
        bothArrows: tool === 'arrow' ? drawSettings.bothArrows : false,
      };
      interactionRef.current = { kind: 'draw', element };
      setLiveDrawing(element);
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }

    // Clear selection on blank canvas click
    setSelectedNodeIds([]);
    setSelectedEdgeId(null);
  };

  const handleViewportPointerMove = (e: React.PointerEvent) => {
    const state = interactionRef.current;
    if (state.kind === 'idle') return;

    if (state.kind === 'pan') {
      const dx = e.clientX - state.startX;
      const dy = e.clientY - state.startY;
      updateActiveBoard((b) => ({
        ...b,
        viewport: { ...b.viewport, x: state.origX + dx, y: state.origY + dy },
      }));
      return;
    }

    if (state.kind === 'drag-node') {
      const dx = (e.clientX - state.startX) / activeBoard.viewport.zoom;
      const dy = (e.clientY - state.startY) / activeBoard.viewport.zoom;
      const map = new Map(state.nodeStarts.map((ns) => [ns.id, ns]));
      updateActiveBoard((b) => ({
        ...b,
        nodes: b.nodes.map((n) => {
          const orig = map.get(n.id);
          if (!orig) return n;
          return { ...n, x: Math.round(orig.x + dx), y: Math.round(orig.y + dy) };
        }),
      }));
      return;
    }

    if (state.kind === 'resize-node') {
      const dx = (e.clientX - state.startX) / activeBoard.viewport.zoom;
      const dy = (e.clientY - state.startY) / activeBoard.viewport.zoom;
      updateActiveBoard((b) => ({
        ...b,
        nodes: b.nodes.map((n) => {
          if (n.id !== state.nodeId) return n;
          const minW = n.kind === 'topic' ? 160 : 210;
          const minH = n.kind === 'photo' ? 140 : 96;
          return {
            ...n,
            width: Math.max(minW, Math.round(state.origW + dx)),
            height: Math.max(minH, Math.round(state.origH + dy)),
          };
        }),
      }));
      return;
    }

    if (state.kind === 'connect') {
      const pt = clientToWorld(e.clientX, e.clientY);
      setLiveEdgePreview({
        fromNodeId: state.fromNodeId,
        fromPort: state.fromPort,
        curX: pt.x,
        curY: pt.y,
      });
      return;
    }

    if (state.kind === 'draw') {
      const pt = clientToWorld(e.clientX, e.clientY);
      const el = state.element;
      let nextPoints: DrawPoint[];
      if (el.type === 'pen' || el.type === 'highlighter') {
        const last = el.points[el.points.length - 1];
        if (Math.hypot(pt.x - last.x, pt.y - last.y) < 2) return;
        nextPoints = [...el.points, pt];
      } else {
        nextPoints = [el.points[0], pt];
      }
      const updated = { ...el, points: nextPoints };
      interactionRef.current = { kind: 'draw', element: updated };
      setLiveDrawing(updated);
    }
  };

  const handleViewportPointerUp = () => {
    const state = interactionRef.current;
    if (state.kind === 'draw') {
      const el = state.element;
      if (el.points.length >= 2) {
        pushHistory();
        updateActiveBoard((b) => ({
          ...b,
          drawings: [...b.drawings, el],
        }));
      }
      setLiveDrawing(null);
    }
    if (state.kind === 'connect') {
      setLiveEdgePreview(null);
    }
    interactionRef.current = { kind: 'idle' };
  };

  const handleWheel = (e: React.WheelEvent) => {
    if ((e.target as HTMLElement).closest('textarea')) return;
    e.preventDefault();
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) return;

    const cursorX = e.clientX - rect.left;
    const cursorY = e.clientY - rect.top;

    // Trackpad pinch or Ctrl+wheel zooms; normal wheel also zooms smoothly
    const factor = e.deltaY < 0 ? 1.09 : 0.918;
    const oldZoom = activeBoard.viewport.zoom;
    const newZoom = Math.min(2.6, Math.max(0.28, oldZoom * factor));

    const worldX = (cursorX - activeBoard.viewport.x) / oldZoom;
    const worldY = (cursorY - activeBoard.viewport.y) / oldZoom;

    updateActiveBoard((b) => ({
      ...b,
      viewport: {
        zoom: Number(newZoom.toFixed(3)),
        x: cursorX - worldX * newZoom,
        y: cursorY - worldY * newZoom,
      },
    }));
  };

  const handleSelectNode = (e: React.PointerEvent, nodeId: string) => {
    setSelectedEdgeId(null);
    if (e.shiftKey) {
      setSelectedNodeIds((prev) =>
        prev.includes(nodeId) ? prev.filter((id) => id !== nodeId) : [...prev, nodeId]
      );
    } else if (!selectedNodeIds.includes(nodeId)) {
      setSelectedNodeIds([nodeId]);
    }
  };

  const handleStartDragNode = (e: React.PointerEvent, nodeId: string) => {
    if (tool === 'pan' || spacePressed || DRAWING_TOOLS.includes(tool) || tool === 'eraser') return;
    const idsToMove = selectedNodeIds.includes(nodeId) ? selectedNodeIds : [nodeId];
    const starts = activeBoard.nodes
      .filter((n) => idsToMove.includes(n.id))
      .map((n) => ({ id: n.id, x: n.x, y: n.y }));

    pushHistory();
    interactionRef.current = {
      kind: 'drag-node',
      startX: e.clientX,
      startY: e.clientY,
      nodeStarts: starts,
    };
  };

  const handleStartResizeNode = (e: React.PointerEvent, nodeId: string) => {
    const node = activeBoard.nodes.find((n) => n.id === nodeId);
    if (!node) return;
    pushHistory();
    interactionRef.current = {
      kind: 'resize-node',
      nodeId,
      startX: e.clientX,
      startY: e.clientY,
      origW: node.width,
      origH: node.height,
    };
  };

  const handleStartConnect = (e: React.PointerEvent, nodeId: string, port: PortSide) => {
    const pt = clientToWorld(e.clientX, e.clientY);
    interactionRef.current = {
      kind: 'connect',
      fromNodeId: nodeId,
      fromPort: port,
      curX: pt.x,
      curY: pt.y,
    };
    setLiveEdgePreview({
      fromNodeId: nodeId,
      fromPort: port,
      curX: pt.x,
      curY: pt.y,
    });
  };

  const handleCompleteConnect = (_e: React.PointerEvent, toNodeId: string, toPort: PortSide) => {
    const state = interactionRef.current;
    if (state.kind !== 'connect') return;
    if (state.fromNodeId === toNodeId) {
      interactionRef.current = { kind: 'idle' };
      setLiveEdgePreview(null);
      return;
    }

    const exists = activeBoard.edges.some(
      (edge) =>
        edge.fromNodeId === state.fromNodeId &&
        edge.toNodeId === toNodeId &&
        edge.fromPort === state.fromPort &&
        edge.toPort === toPort
    );

    if (!exists) {
      pushHistory();
      const newEdge: BoardEdge = {
        id: uid('edge'),
        fromNodeId: state.fromNodeId,
        fromPort: state.fromPort,
        toNodeId,
        toPort,
      };
      updateActiveBoard((b) => ({
        ...b,
        edges: [...b.edges, newEdge],
      }));
      setSelectedEdgeId(newEdge.id);
    }

    interactionRef.current = { kind: 'idle' };
    setLiveEdgePreview(null);
  };

  const handleEraseDrawing = (drawId: string) => {
    if (tool !== 'eraser') return;
    pushHistory();
    updateActiveBoard((b) => ({
      ...b,
      drawings: b.drawings.filter((d) => d.id !== drawId),
    }));
  };

  const fitView = useCallback(() => {
    if (activeBoard.nodes.length === 0) {
      updateActiveBoard((b) => ({ ...b, viewport: { x: 80, y: 60, zoom: 1 } }));
      return;
    }
    const rect = viewportRef.current?.getBoundingClientRect();
    const vw = rect ? rect.width : 1200;
    const vh = rect ? rect.height : 700;
    const minX = Math.min(...activeBoard.nodes.map((n) => n.x)) - 60;
    const minY = Math.min(...activeBoard.nodes.map((n) => n.y)) - 60;
    const maxX = Math.max(...activeBoard.nodes.map((n) => n.x + n.width)) + 60;
    const maxY = Math.max(...activeBoard.nodes.map((n) => n.y + n.height)) + 60;
    const zoom = Math.min(1.15, Math.max(0.35, Math.min(vw / (maxX - minX), vh / (maxY - minY))));
    updateActiveBoard((b) => ({
      ...b,
      viewport: {
        zoom: Number(zoom.toFixed(2)),
        x: (vw - (maxX - minX) * zoom) / 2 - minX * zoom,
        y: (vh - (maxY - minY) * zoom) / 2 - minY * zoom,
      },
    }));
  }, [activeBoard.nodes, updateActiveBoard]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const typing = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA';

      if (e.code === 'Space' && !typing) {
        e.preventDefault();
        setSpacePressed(true);
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveNow();
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !typing) {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd' && !typing && selectedNodeIds.length > 0) {
        e.preventDefault();
        handleDuplicateNode(selectedNodeIds[0]);
        return;
      }

      if (typing) return;

      const key = e.key.toLowerCase();
      if (key === 'v') setTool('select');
      if (key === 'h') setTool('pan');
      if (key === 'c') setTool('connect');
      if (key === 'p') setTool('pen');
      if (key === 'm') setTool('highlighter');
      if (key === 'l') setTool('line');
      if (key === 'a') setTool('arrow');
      if (key === 'r') setTool('rect');
      if (key === 'o') setTool('ellipse');
      if (key === 't') setTool('text');
      if (key === 'e') setTool('eraser');
      if (key === 'escape') {
        setTool('select');
        setQuickAddOpen(false);
        setBoardsMenuOpen(false);
        setLightboxNode(null);
      }

      if (key === 'delete' || key === 'backspace') {
        if (selectedEdgeId) {
          pushHistory();
          updateActiveBoard((b) => ({
            ...b,
            edges: b.edges.filter((ed) => ed.id !== selectedEdgeId),
          }));
          setSelectedEdgeId(null);
        } else if (selectedNodeIds.length > 0) {
          pushHistory();
          const setIds = new Set(selectedNodeIds);
          updateActiveBoard((b) => ({
            ...b,
            nodes: b.nodes.filter((n) => !setIds.has(n.id)),
            edges: b.edges.filter((ed) => !setIds.has(ed.fromNodeId) && !setIds.has(ed.toNodeId)),
          }));
          setSelectedNodeIds([]);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [handleUndo, handleRedo, handleDuplicateNode, selectedNodeIds, selectedEdgeId, pushHistory, updateActiveBoard]);

  // Render SVG drawing element
  const renderDrawing = (el: DrawingElement, isPreview = false) => {
    const dash = getStrokeDasharray(el.style, el.strokeWidth);
    const markerId = `arrow-${el.color.replace('#', '')}`;
    const commonProps = {
      stroke: el.color,
      strokeWidth: el.strokeWidth,
      strokeOpacity: el.opacity,
      strokeDasharray: dash,
      strokeLinecap: 'round' as const,
      strokeLinejoin: 'round' as const,
      fill: 'none',
    };

    let shapeEl: React.ReactNode = null;

    if (el.type === 'pen' || el.type === 'highlighter') {
      const d = buildSmoothPath(el.points, drawSettings.smooth);
      shapeEl = <path d={d} {...commonProps} />;
    } else if (el.type === 'line' || el.type === 'arrow') {
      const [p1, p2] = [el.points[0], el.points[el.points.length - 1]];
      if (!p1 || !p2) return null;
      shapeEl = (
        <line
          x1={p1.x}
          y1={p1.y}
          x2={p2.x}
          y2={p2.y}
          {...commonProps}
          markerEnd={el.type === 'arrow' ? `url(#${markerId})` : undefined}
          markerStart={el.type === 'arrow' && el.bothArrows ? `url(#${markerId})` : undefined}
        />
      );
    } else if (el.type === 'rect') {
      const [p1, p2] = [el.points[0], el.points[el.points.length - 1]];
      if (!p1 || !p2) return null;
      const x = Math.min(p1.x, p2.x);
      const y = Math.min(p1.y, p2.y);
      const w = Math.abs(p2.x - p1.x);
      const h = Math.abs(p2.y - p1.y);
      shapeEl = (
        <rect
          x={x}
          y={y}
          width={w}
          height={h}
          rx={6}
          {...commonProps}
          fill={el.fillOpacity ? el.color : 'none'}
          fillOpacity={el.fillOpacity || 0}
        />
      );
    } else if (el.type === 'ellipse') {
      const [p1, p2] = [el.points[0], el.points[el.points.length - 1]];
      if (!p1 || !p2) return null;
      const cx = (p1.x + p2.x) / 2;
      const cy = (p1.y + p2.y) / 2;
      const rx = Math.abs(p2.x - p1.x) / 2;
      const ry = Math.abs(p2.y - p1.y) / 2;
      shapeEl = (
        <ellipse
          cx={cx}
          cy={cy}
          rx={rx}
          ry={ry}
          {...commonProps}
          fill={el.fillOpacity ? el.color : 'none'}
          fillOpacity={el.fillOpacity || 0}
        />
      );
    }

    return (
      <g
        key={el.id}
        className={!isPreview && tool === 'eraser' ? 'drawing-hit' : undefined}
        onPointerEnter={(e) => {
          if (tool === 'eraser' && e.buttons === 1) handleEraseDrawing(el.id);
        }}
        onPointerDown={(e) => {
          if (tool === 'eraser') {
            e.stopPropagation();
            handleEraseDrawing(el.id);
          }
        }}
      >
        {shapeEl}
      </g>
    );
  };

  // Unique arrow marker colors for SVG defs
  const arrowColors = useMemo(() => {
    const colors = new Set<string>([drawSettings.color, '#f4f4f5']);
    activeBoard.drawings.forEach((d) => {
      if (d.type === 'arrow') colors.add(d.color);
    });
    return Array.from(colors);
  }, [activeBoard.drawings, drawSettings.color]);

  const viewportCursorClass = spacePressed
    ? 'tool-pan panning'
    : tool === 'pan'
    ? 'tool-pan'
    : tool === 'connect'
    ? 'tool-connect'
    : tool === 'text'
    ? 'tool-text'
    : tool === 'eraser'
    ? 'tool-eraser'
    : DRAWING_TOOLS.includes(tool)
    ? 'tool-draw'
    : '';

  return (
    <div className="app-shell">
      {/* Ambient brushed-obsidian sheen matching reference screenshot */}
      <div className="canvas-ambient" />
      {activeBoard.showDots && <div className="canvas-dots" />}

      {/* Top Navigation Bar */}
      <header className="topbar">
        <div className="topbar-left">
          <button
            type="button"
            className="brand-mark"
            title="73 Playbooks"
            onClick={() => setBoardsMenuOpen((v) => !v)}
            style={{ padding: 2, overflow: 'hidden' }}
          >
            <img
              src="./assets/logo-73.png"
              alt="73"
              style={{ width: 24, height: 24, borderRadius: 6, display: 'block' }}
            />
          </button>
          <div className="crumb-group no-drag">
            <button
              type="button"
              className="crumb-btn"
              onClick={() => setBoardsMenuOpen((v) => !v)}
            >
              Playbooks
              <ChevronDown size={13} />
            </button>
            <span className="crumb-sep">/</span>
            <input
              type="text"
              className="board-title-input"
              value={activeBoard.name}
              onChange={(e) => updateActiveBoard((b) => ({ ...b, name: e.target.value }))}
              title="Rename board"
            />
            <span className="meta-pill">
              <span className={`status-dot ${saveState === 'saved' ? 'saved' : ''}`} />
              {isNativeDesktop() ? 'PC Local' : saveState === 'saved' ? 'Saved' : 'Saving…'}
            </span>
          </div>
        </div>

        <div className="topbar-right no-drag">
          <button
            type="button"
            className="topbar-btn topbar-btn-icon"
            title="Undo (Ctrl+Z)"
            disabled={undoStack.length === 0}
            onClick={handleUndo}
          >
            <Undo2 size={14} />
          </button>
          <button
            type="button"
            className="topbar-btn topbar-btn-icon"
            title="Redo (Ctrl+Shift+Z)"
            disabled={redoStack.length === 0}
            onClick={handleRedo}
          >
            <Redo2 size={14} />
          </button>
          <button
            type="button"
            className={`topbar-btn topbar-btn-icon ${activeBoard.showDots ? 'active' : ''}`}
            title="Toggle subtle dot grid"
            style={{
              color: activeBoard.showDots ? '#f4f4f5' : undefined,
              borderColor: activeBoard.showDots ? 'rgba(255,255,255,0.28)' : undefined,
            }}
            onClick={() => updateActiveBoard((b) => ({ ...b, showDots: !b.showDots }))}
          >
            <Grid3X3 size={14} />
          </button>
          <button
            type="button"
            className="topbar-btn"
            style={{
              borderColor: floatOpenOutside ? 'rgba(255,255,255,0.34)' : undefined,
              color: floatOpenOutside ? '#f4f4f5' : undefined,
            }}
            onClick={() => setFloatStudioOpen(true)}
            title="Customize & launch always-on-top floating note"
          >
            <PictureInPicture2 size={13} />
            Float Note
          </button>
          <button
            type="button"
            className="topbar-btn"
            onClick={() => setHistoryOpen((v) => !v)}
          >
            <History size={13} />
            History
          </button>
          <button type="button" className="topbar-btn topbar-btn-primary" onClick={handleSaveNow}>
            <Save size={13} />
            Save
          </button>
        </div>
      </header>

      {/* Playbooks Switcher Dropdown */}
      {boardsMenuOpen && (
        <div className="board-dropdown" onPointerDown={(e) => e.stopPropagation()}>
          <div className="dropdown-section-title">Trading Playbooks</div>
          {boards.map((b) => (
            <div
              key={b.id}
              className={`board-item ${b.id === activeBoard.id ? 'active' : ''}`}
              onClick={() => {
                setActiveBoardId(b.id);
                setBoardsMenuOpen(false);
                setSelectedNodeIds([]);
                setSelectedEdgeId(null);
              }}
            >
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {b.name}
              </span>
              {boards.length > 1 && (
                <button
                  type="button"
                  className="mini-icon-btn danger"
                  title="Delete board"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteBoard(b.id);
                  }}
                >
                  <Trash2 size={11} />
                </button>
              )}
            </div>
          ))}
          <div className="dropdown-sep" />
          <button type="button" className="quick-menu-item" onClick={handleCreateBoard}>
            <Plus size={14} />
            New Playbook Board
          </button>
          <button
            type="button"
            className="quick-menu-item"
            onClick={async () => {
              const ok = await exportBoardsBackup(boards);
              if (ok) showToast('Backup exported');
              setBoardsMenuOpen(false);
            }}
          >
            <Download size={14} />
            Export Backup JSON
          </button>
          <button
            type="button"
            className="quick-menu-item"
            onClick={() => {
              if (window.tradeSlateNative?.isNative) {
                window.tradeSlateNative.importBackup().then((raw) => {
                  if (!raw) return;
                  try {
                    const parsed = JSON.parse(raw) as TradingBoard[];
                    if (Array.isArray(parsed) && parsed.length) {
                      setBoards(parsed);
                      setActiveBoardId(parsed[0].id);
                      showToast('Backup imported');
                    }
                  } catch {
                    showToast('Invalid backup file');
                  }
                });
              } else {
                importInputRef.current?.click();
              }
              setBoardsMenuOpen(false);
            }}
          >
            <Upload size={14} />
            Import Backup JSON
          </button>
          {isNativeDesktop() && (
            <button
              type="button"
              className="quick-menu-item"
              onClick={() => {
                window.tradeSlateNative?.openDataFolder();
                setBoardsMenuOpen(false);
              }}
            >
              <FolderOpen size={14} />
              Open Media Folder
            </button>
          )}
        </div>
      )}

      <input
        ref={importInputRef}
        type="file"
        accept=".json"
        style={{ display: 'none' }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          file.text().then((raw) => {
            try {
              const parsed = JSON.parse(raw) as TradingBoard[];
              if (Array.isArray(parsed) && parsed.length) {
                setBoards(parsed);
                setActiveBoardId(parsed[0].id);
                showToast('Backup imported');
              }
            } catch {
              showToast('Invalid backup JSON');
            }
          });
          e.target.value = '';
        }}
      />

      {/* Left Vertical Tool Dock (matching reference silhouette) */}
      <aside className="left-dock">
        {(
          [
            { id: 'select', icon: MousePointer2, label: 'Select / Move (V)' },
            { id: 'pan', icon: Hand, label: 'Pan Canvas (H / Space)' },
            { id: 'connect', icon: GitBranch, label: 'Connect Nodes (C)' },
          ] as { id: ToolMode; icon: React.ComponentType<{ size?: number }>; label: string }[]
        ).map(({ id, icon: Icon, label }) => (
          <button
            key={id}
            type="button"
            className={`dock-btn ${tool === id ? 'active' : ''}`}
            onClick={() => setTool(id)}
          >
            <Icon size={16} />
            <span className="dock-tooltip">{label}</span>
          </button>
        ))}

        <div className="dock-divider" />

        {(
          [
            { id: 'pen', icon: PenTool, label: 'Freehand Pen (P)' },
            { id: 'highlighter', icon: Highlighter, label: 'Highlighter (M)' },
            { id: 'line', icon: Minus, label: 'Trend Line (L)' },
            { id: 'arrow', icon: ArrowUpRight, label: 'Arrow (A)' },
            { id: 'rect', icon: Square, label: 'Zone Box / OB (R)' },
            { id: 'ellipse', icon: Circle, label: 'Circle / Sweep (O)' },
            { id: 'text', icon: Type, label: 'Text Label (T)' },
            { id: 'eraser', icon: Eraser, label: 'Erase Drawings (E)' },
          ] as { id: ToolMode; icon: React.ComponentType<{ size?: number }>; label: string }[]
        ).map(({ id, icon: Icon, label }) => (
          <button
            key={id}
            type="button"
            className={`dock-btn ${tool === id ? 'active' : ''}`}
            onClick={() => setTool(id)}
          >
            <Icon size={16} />
            <span className="dock-tooltip">{label}</span>
          </button>
        ))}

        <div className="dock-divider" />

        <button type="button" className="dock-btn" onClick={() => addNode('video')}>
          <Video size={16} />
          <span className="dock-tooltip">Add Video Note Card</span>
        </button>
        <button type="button" className="dock-btn" onClick={() => addNode('photo')}>
          <ImageIcon size={16} />
          <span className="dock-tooltip">Add Photo Example Card</span>
        </button>
        <button type="button" className="dock-btn" onClick={() => addNode('sticky')}>
          <StickyNote size={16} />
          <span className="dock-tooltip">Add Glassy Black Note</span>
        </button>

        <div className="dock-spacer" />

        <button
          type="button"
          className={`dock-btn ${showMinimap ? 'active' : ''}`}
          onClick={() => setShowMinimap((m) => !m)}
        >
          <MapIcon size={15} />
          <span className="dock-tooltip">Toggle Minimap</span>
        </button>
      </aside>

      {/* Floating Drawing Customization Bar */}
      {DRAWING_TOOLS.includes(tool) && (
        <DrawingStyleBar
          tool={tool}
          settings={drawSettings}
          onChange={(patch) => setDrawSettings((s) => ({ ...s, ...patch }))}
          drawingCount={activeBoard.drawings.length}
          onClearDrawings={() => {
            pushHistory();
            updateActiveBoard((b) => ({ ...b, drawings: [] }));
            showToast('Cleared drawings');
          }}
        />
      )}

      {/* Main Infinite Canvas */}
      <main
        ref={viewportRef}
        className={`canvas-viewport ${viewportCursorClass}`}
        onPointerDown={handleViewportPointerDown}
        onPointerMove={handleViewportPointerMove}
        onPointerUp={handleViewportPointerUp}
        onWheel={handleWheel}
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleCanvasDrop}
      >
        <div
          className="canvas-world"
          style={{
            transform: `translate(${activeBoard.viewport.x}px, ${activeBoard.viewport.y}px) scale(${activeBoard.viewport.zoom})`,
          }}
        >
          {/* SVG Layer for curved white bezier connections & freehand annotations */}
          <svg className="canvas-svg-layer" width={1} height={1}>
            <defs>
              {arrowColors.map((color) => (
                <marker
                  key={color}
                  id={`arrow-${color.replace('#', '')}`}
                  markerWidth="8"
                  markerHeight="8"
                  refX="6"
                  refY="4"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 7 4 L 0 7 Z" fill={color} />
                </marker>
              ))}
            </defs>

            {/* Saved Connector Edges */}
            {activeBoard.edges.map((edge) => {
              const fromNode = activeBoard.nodes.find((n) => n.id === edge.fromNodeId);
              const toNode = activeBoard.nodes.find((n) => n.id === edge.toNodeId);
              if (!fromNode || !toNode) return null;
              const p1 = getPortPoint(fromNode, edge.fromPort);
              const p2 = getPortPoint(toNode, edge.toPort);
              const { path } = getEdgeBezier(p1, edge.fromPort, p2, edge.toPort);
              const isSelected = selectedEdgeId === edge.id;
              return (
                <g
                  key={edge.id}
                  className={`edge-group ${isSelected ? 'selected' : ''}`}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setSelectedEdgeId(edge.id);
                    setSelectedNodeIds([]);
                  }}
                >
                  <path d={path} className="edge-path-hit" />
                  <path
                    d={path}
                    className="edge-path-visible"
                    strokeDasharray={edge.dashed ? '6 5' : undefined}
                  />
                  {/* Tiny white end anchor glow dots matching reference */}
                  <circle cx={p1.x} cy={p1.y} r={3.2} fill="#f4f4f5" />
                  <circle cx={p2.x} cy={p2.y} r={3.2} fill="#f4f4f5" />
                </g>
              );
            })}

            {/* Live edge wire preview while dragging */}
            {liveEdgePreview && (() => {
              const fromNode = activeBoard.nodes.find((n) => n.id === liveEdgePreview.fromNodeId);
              if (!fromNode) return null;
              const p1 = getPortPoint(fromNode, liveEdgePreview.fromPort);
              const p2 = { x: liveEdgePreview.curX, y: liveEdgePreview.curY };
              const toSide = getNearestPort(
                { ...fromNode, x: p2.x - 10, y: p2.y - 10, width: 20, height: 20 },
                p1
              );
              const { path } = getEdgeBezier(p1, liveEdgePreview.fromPort, p2, toSide);
              return (
                <path
                  d={path}
                  fill="none"
                  stroke="rgba(255,255,255,0.85)"
                  strokeWidth={1.75}
                  strokeDasharray="5 4"
                />
              );
            })()}

            {/* Freehand & shape drawings */}
            {activeBoard.drawings.map((d) => renderDrawing(d))}
            {liveDrawing && renderDrawing(liveDrawing, true)}
          </svg>

          {/* Interactive Connector Edge Label Pills */}
          {activeBoard.edges.map((edge) => {
            const fromNode = activeBoard.nodes.find((n) => n.id === edge.fromNodeId);
            const toNode = activeBoard.nodes.find((n) => n.id === edge.toNodeId);
            if (!fromNode || !toNode) return null;
            const p1 = getPortPoint(fromNode, edge.fromPort);
            const p2 = getPortPoint(toNode, edge.toPort);
            const { mid } = getEdgeBezier(p1, edge.fromPort, p2, edge.toPort);
            const isSelected = selectedEdgeId === edge.id;
            if (!edge.label && !isSelected) return null;
            return (
              <div
                key={`lbl-${edge.id}`}
                className={`edge-label-pill ${isSelected ? 'selected' : ''}`}
                style={{ left: mid.x, top: mid.y }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setSelectedEdgeId(edge.id);
                  setSelectedNodeIds([]);
                }}
              >
                {isSelected ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <input
                      type="text"
                      value={edge.label || ''}
                      placeholder="label..."
                      autoFocus
                      style={{
                        background: 'transparent',
                        border: 'none',
                        outline: 'none',
                        color: '#f4f4f5',
                        fontSize: 10.5,
                        fontFamily: 'var(--font-mono)',
                        width: 72,
                      }}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateActiveBoard((b) => ({
                          ...b,
                          edges: b.edges.map((ed) => (ed.id === edge.id ? { ...ed, label: val } : ed)),
                        }));
                      }}
                    />
                    <button
                      type="button"
                      className="mini-icon-btn"
                      style={{ width: 16, height: 16 }}
                      title="Toggle dashed"
                      onClick={() =>
                        updateActiveBoard((b) => ({
                          ...b,
                          edges: b.edges.map((ed) =>
                            ed.id === edge.id ? { ...ed, dashed: !ed.dashed } : ed
                          ),
                        }))
                      }
                    >
                      <Minus size={11} />
                    </button>
                    <button
                      type="button"
                      className="mini-icon-btn danger"
                      style={{ width: 16, height: 16 }}
                      title="Delete connection"
                      onClick={() => {
                        pushHistory();
                        updateActiveBoard((b) => ({
                          ...b,
                          edges: b.edges.filter((ed) => ed.id !== edge.id),
                        }));
                        setSelectedEdgeId(null);
                      }}
                    >
                      <Trash2 size={10} />
                    </button>
                  </div>
                ) : (
                  edge.label
                )}
              </div>
            );
          })}

          {/* Board Cards */}
          {activeBoard.nodes.map((node) => (
            <NodeCard
              key={node.id}
              node={node}
              selected={selectedNodeIds.includes(node.id)}
              onSelect={handleSelectNode}
              onStartDrag={handleStartDragNode}
              onStartResize={handleStartResizeNode}
              onStartConnect={handleStartConnect}
              onCompleteConnect={handleCompleteConnect}
              onUpdate={handleUpdateNode}
              onDelete={handleDeleteNode}
              onDuplicate={handleDuplicateNode}
              onUploadMedia={handleUploadMedia}
              onOpenLightbox={setLightboxNode}
            />
          ))}
        </div>
      </main>

      {/* Quick Add Menu Popover */}
      {quickAddOpen && (
        <div className="quick-menu" onPointerDown={(e) => e.stopPropagation()}>
          <button type="button" className="quick-menu-item" onClick={() => addNode('video')}>
            <Video size={14} />
            Video Explanation Card
            <small>MP4</small>
          </button>
          <button type="button" className="quick-menu-item" onClick={() => addNode('photo')}>
            <ImageIcon size={14} />
            Photo Example Card
            <small>IMG</small>
          </button>
          <button type="button" className="quick-menu-item" onClick={() => addNode('sticky')}>
            <StickyNote size={14} />
            Glassy Black Note
            <small>Note</small>
          </button>
          <button type="button" className="quick-menu-item" onClick={() => addNode('topic')}>
            <Layers size={14} />
            Topic Hub Node
            <small>Hub</small>
          </button>
          <button type="button" className="quick-menu-item" onClick={() => addNode('text')}>
            <Type size={14} />
            Text Label (HH / BOS)
            <small>T</small>
          </button>
        </div>
      )}

      {/* Bottom Center Floating Action Pill (matches reference screenshot!) */}
      <div className="bottom-pill">
        <button
          type="button"
          className="pill-plus-btn"
          title="Add card to board"
          onClick={() => setQuickAddOpen((v) => !v)}
        >
          <Plus size={17} />
        </button>
        <button type="button" className="pill-primary-btn" onClick={() => addNode('video')}>
          <Video size={14} />
          Add Video Note
        </button>
      </div>

      {/* Bottom Right Minimap */}
      {showMinimap && (
        <div className="minimap">
          <svg width="100%" height="100%" viewBox="-120 -60 1350 860">
            {activeBoard.edges.map((edge) => {
              const a = activeBoard.nodes.find((n) => n.id === edge.fromNodeId);
              const b = activeBoard.nodes.find((n) => n.id === edge.toNodeId);
              if (!a || !b) return null;
              return (
                <line
                  key={edge.id}
                  x1={a.x + a.width / 2}
                  y1={a.y + a.height / 2}
                  x2={b.x + b.width / 2}
                  y2={b.y + b.height / 2}
                  stroke="rgba(255,255,255,0.28)"
                  strokeWidth={4}
                />
              );
            })}
            {activeBoard.nodes.map((n) => (
              <rect
                key={n.id}
                x={n.x}
                y={n.y}
                width={n.width}
                height={n.height}
                rx={16}
                fill={selectedNodeIds.includes(n.id) ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.16)'}
              />
            ))}
          </svg>
        </div>
      )}

      {/* Bottom Right Zoom Controls */}
      <div className="zoom-pill">
        <button
          type="button"
          className="zoom-btn"
          title="Zoom out"
          onClick={() =>
            updateActiveBoard((b) => ({
              ...b,
              viewport: { ...b.viewport, zoom: Math.max(0.3, Number((b.viewport.zoom - 0.1).toFixed(2))) },
            }))
          }
        >
          <Minimize2 size={12} />
        </button>
        <div
          className="zoom-readout"
          title="Click to reset zoom to 100%"
          onClick={() =>
            updateActiveBoard((b) => ({
              ...b,
              viewport: { ...b.viewport, zoom: 1 },
            }))
          }
        >
          {Math.round(activeBoard.viewport.zoom * 100)}%
        </div>
        <button
          type="button"
          className="zoom-btn"
          title="Zoom in"
          onClick={() =>
            updateActiveBoard((b) => ({
              ...b,
              viewport: { ...b.viewport, zoom: Math.min(2.4, Number((b.viewport.zoom + 0.1).toFixed(2))) },
            }))
          }
        >
          <Plus size={12} />
        </button>
        <button type="button" className="zoom-btn" title="Fit board in view" onClick={fitView}>
          <Maximize size={12} />
        </button>
      </div>

      {/* History & Snapshots Drawer */}
      {historyOpen && (
        <aside className="side-drawer">
          <div className="drawer-header">
            <span>History & Snapshots</span>
            <button type="button" className="mini-icon-btn" onClick={() => setHistoryOpen(false)}>
              <X size={14} />
            </button>
          </div>
          <div className="drawer-body">
            <button
              type="button"
              className="topbar-btn topbar-btn-primary"
              style={{ width: '100%', justifyContent: 'center', height: 32 }}
              onClick={handleCreateSnapshot}
            >
              <Copy size={13} />
              Save Snapshot Now
            </button>

            <div className="drawer-card">
              <div className="drawer-card-title">Current Board Stats</div>
              <div className="drawer-card-meta">
                {activeBoard.nodes.length} cards · {activeBoard.edges.length} links ·{' '}
                {activeBoard.drawings.length} drawings
              </div>
              <div className="drawer-card-meta">
                Storage: {isNativeDesktop() ? 'Native PC Disk (Offline)' : 'Browser IndexedDB (Local)'}
              </div>
            </div>

            {activeBoard.snapshots.length === 0 ? (
              <div style={{ fontSize: 12, color: 'var(--text-faint)', padding: '12px 4px', textAlign: 'center' }}>
                No snapshots yet. Save one before rearranging your trading playbook.
              </div>
            ) : (
              activeBoard.snapshots.map((snap) => (
                <div key={snap.id} className="drawer-card">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span className="drawer-card-title">{snap.label}</span>
                    <button
                      type="button"
                      className="speed-btn"
                      onClick={() => {
                        pushHistory();
                        updateActiveBoard((b) => ({
                          ...b,
                          nodes: structuredClone(snap.nodes),
                          edges: structuredClone(snap.edges),
                          drawings: structuredClone(snap.drawings),
                        }));
                        showToast(`Restored ${snap.label}`);
                      }}
                    >
                      Restore
                    </button>
                  </div>
                  <div className="drawer-card-meta">
                    {new Date(snap.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} ·{' '}
                    {snap.nodeCount} cards · {snap.drawingCount} strokes
                  </div>
                </div>
              ))
            )}
          </div>
        </aside>
      )}

      {/* Fullscreen Media Lightbox Modal */}
      {lightboxNode && (
        <div className="modal-backdrop" onClick={() => setLightboxNode(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <div style={{ fontSize: 13.5, fontWeight: 600 }}>{lightboxNode.title}</div>
                {lightboxNode.subtitle && (
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{lightboxNode.subtitle}</div>
                )}
              </div>
              <button type="button" className="mini-icon-btn" onClick={() => setLightboxNode(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="modal-body">
              {lightboxNode.kind === 'video' ? (
                <video src={lightboxNode.mediaUrl} controls autoPlay />
              ) : (
                <img src={lightboxNode.mediaUrl} alt={lightboxNode.title} />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Floating Note Studio Modal */}
      {floatStudioOpen && (
        <FloatingNoteStudio
          config={floatConfig}
          isOpenOutside={floatOpenOutside}
          onChange={setFloatConfig}
          onToggleItem={(sectionId, itemId) => {
            setFloatConfig((prev) => ({
              ...prev,
              sections: prev.sections.map((sec) =>
                sec.id === sectionId
                  ? {
                      ...sec,
                      items: sec.items.map((it) =>
                        it.id === itemId ? { ...it, done: !it.done } : it
                      ),
                    }
                  : sec
              ),
            }));
          }}
          onLaunch={async () => {
            if (window.tradeSlateNative?.openFloatingNote) {
              await window.tradeSlateNative.openFloatingNote(floatConfig);
              setFloatOpenOutside(true);
              setFloatStudioOpen(false);
              showToast('Floating note launched outside 73');
            } else {
              setFloatOpenOutside(true);
              setFloatStudioOpen(false);
              showToast('Floating note preview active — drag anywhere');
            }
          }}
          onCloseOutside={async () => {
            if (window.tradeSlateNative?.closeFloatingNote) {
              await window.tradeSlateNative.closeFloatingNote();
            }
            setFloatOpenOutside(false);
            showToast('Floating note hidden');
          }}
          onCloseModal={() => setFloatStudioOpen(false)}
        />
      )}

      {/* Draggable Floating Note Preview (browser mode; Electron uses real OS window) */}
      {floatOpenOutside && !isNativeDesktop() && (
        <div
          className="browser-float-overlay"
          style={{ left: browserFloatPos.x, top: browserFloatPos.y }}
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).closest('button')) return;
            floatDragRef.current = {
              sx: e.clientX,
              sy: e.clientY,
              ox: browserFloatPos.x,
              oy: browserFloatPos.y,
            };
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!floatDragRef.current) return;
            setBrowserFloatPos({
              x: floatDragRef.current.ox + (e.clientX - floatDragRef.current.sx),
              y: floatDragRef.current.oy + (e.clientY - floatDragRef.current.sy),
            });
          }}
          onPointerUp={() => {
            floatDragRef.current = null;
          }}
        >
          <FloatingNoteView
            config={floatConfig}
            onToggleItem={(sectionId, itemId) => {
              setFloatConfig((prev) => ({
                ...prev,
                sections: prev.sections.map((sec) =>
                  sec.id === sectionId
                    ? {
                        ...sec,
                        items: sec.items.map((it) =>
                          it.id === itemId ? { ...it, done: !it.done } : it
                        ),
                      }
                    : sec
                ),
              }));
            }}
            onMenuClick={() => setFloatStudioOpen(true)}
          />
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="toast">
          <Check size={13} />
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
