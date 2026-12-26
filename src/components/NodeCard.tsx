import React, { useRef, useState } from 'react';
import {
  TrendingUp,
  Video,
  Image as ImageIcon,
  StickyNote,
  Target,
  Layers,
  CheckCircle2,
  AlertCircle,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize2,
  Upload,
  Copy,
  Trash2,
  Repeat,
  ChevronDown,
  ChevronUp,
  RefreshCw,
} from 'lucide-react';
import type { BoardNode, PortSide, StickyTint } from '../types';
import { formatTime } from '../geometry';
import { formatFileSize } from '../storage';

const TINT_OPTIONS: { id: StickyTint; swatch: string; label: string }[] = [
  { id: 'obsidian', swatch: '#18181b', label: 'Obsidian Glass' },
  { id: 'graphite', swatch: '#27272a', label: 'Graphite Glass' },
  { id: 'emerald', swatch: '#112a21', label: 'Bullish Glass' },
  { id: 'crimson', swatch: '#2a1518', label: 'Bearish Glass' },
  { id: 'amber', swatch: '#2a2212', label: 'Caution Glass' },
];

const SPEEDS = [0.5, 1, 1.25, 1.5, 2];

interface NodeCardProps {
  node: BoardNode;
  selected: boolean;
  onSelect: (e: React.PointerEvent, nodeId: string) => void;
  onStartDrag: (e: React.PointerEvent, nodeId: string) => void;
  onStartResize: (e: React.PointerEvent, nodeId: string) => void;
  onStartConnect: (e: React.PointerEvent, nodeId: string, port: PortSide) => void;
  onCompleteConnect: (e: React.PointerEvent, nodeId: string, port: PortSide) => void;
  onUpdate: (nodeId: string, patch: Partial<BoardNode>) => void;
  onDelete: (nodeId: string) => void;
  onDuplicate: (nodeId: string) => void;
  onUploadMedia: (nodeId: string, kind: 'video' | 'image', file?: File) => void;
  onOpenLightbox: (node: BoardNode) => void;
}

function renderNodeIcon(icon?: BoardNode['icon'], kind?: BoardNode['kind']) {
  const key = icon || (kind === 'video' ? 'video' : kind === 'photo' ? 'image' : kind === 'sticky' ? 'note' : 'trend');
  switch (key) {
    case 'trend':
      return <TrendingUp size={15} />;
    case 'video':
      return <Video size={15} />;
    case 'image':
      return <ImageIcon size={15} />;
    case 'target':
      return <Target size={15} />;
    case 'layers':
      return <Layers size={15} />;
    case 'check':
      return <CheckCircle2 size={15} />;
    case 'alert':
      return <AlertCircle size={15} />;
    default:
      return <StickyNote size={15} />;
  }
}

export const NodeCard: React.FC<NodeCardProps> = ({
  node,
  selected,
  onSelect,
  onStartDrag,
  onStartResize,
  onStartConnect,
  onCompleteConnect,
  onUpdate,
  onDelete,
  onDuplicate,
  onUploadMedia,
  onOpenLightbox,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragOver, setDragOver] = useState(false);

  // Custom video player state
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [loop, setLoop] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speedIdx, setSpeedIdx] = useState(1);

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
    } else {
      v.pause();
    }
  };

  const cycleSpeed = () => {
    const next = (speedIdx + 1) % SPEEDS.length;
    setSpeedIdx(next);
    if (videoRef.current) {
      videoRef.current.playbackRate = SPEEDS[next];
    }
  };

  const handleDrop = (e: React.DragEvent, kind: 'video' | 'image') => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      onUploadMedia(node.id, kind, file);
    }
  };

  const triggerPick = (kind: 'video' | 'image') => {
    if (window.tradeSlateNative?.isNative) {
      onUploadMedia(node.id, kind);
    } else {
      fileInputRef.current?.click();
    }
  };

  const renderPorts = () => (
    <>
      {(['top', 'right', 'bottom', 'left'] as PortSide[]).map((side) => (
        <div
          key={side}
          className={`port-dot port-${side}`}
          title="Drag to connect"
          onPointerDown={(e) => {
            e.stopPropagation();
            onStartConnect(e, node.id, side);
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            onCompleteConnect(e, node.id, side);
          }}
        />
      ))}
    </>
  );

  // Pure floating text label node (HH, HL, BOS, CHoCH...)
  if (node.kind === 'text') {
    return (
      <div
        className={`text-node ${selected ? 'selected' : ''}`}
        style={{ left: node.x, top: node.y }}
        onPointerDown={(e) => {
          onSelect(e, node.id);
          if ((e.target as HTMLElement).tagName !== 'INPUT') {
            onStartDrag(e, node.id);
          }
        }}
      >
        <input
          type="text"
          className="text-node-input"
          value={node.title}
          style={{
            fontSize: node.fontSize || 14,
            width: `${Math.max(4, node.title.length + 1)}ch`,
          }}
          onChange={(e) => onUpdate(node.id, { title: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === 'Escape') (e.target as HTMLInputElement).blur();
          }}
        />
      </div>
    );
  }

  // Compact Topic Hub Node (exact reference silhouette)
  if (node.kind === 'topic') {
    return (
      <div
        className={`board-node ${selected ? 'selected' : ''}`}
        style={{ left: node.x, top: node.y, width: node.width, minHeight: node.height }}
        onPointerDown={(e) => onSelect(e, node.id)}
      >
        {renderPorts()}
        <div
          className="topic-node-inner"
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).tagName !== 'INPUT' && !(e.target as HTMLElement).closest('button')) {
              onStartDrag(e, node.id);
            }
          }}
        >
          <div className="node-icon-box highlight-on-select">{renderNodeIcon(node.icon, node.kind)}</div>
          <div className="node-title-wrap">
            <input
              type="text"
              className="node-title-input"
              value={node.title}
              placeholder="Topic title"
              onChange={(e) => onUpdate(node.id, { title: e.target.value })}
            />
            <input
              type="text"
              className="node-subtitle-input"
              value={node.subtitle || ''}
              placeholder="Subtitle / tag"
              onChange={(e) => onUpdate(node.id, { subtitle: e.target.value })}
            />
          </div>
          <div className="node-actions">
            <button
              type="button"
              className="mini-icon-btn"
              title="Duplicate"
              onClick={() => onDuplicate(node.id)}
            >
              <Copy size={12} />
            </button>
            <button
              type="button"
              className="mini-icon-btn danger"
              title="Delete"
              onClick={() => onDelete(node.id)}
            >
              <Trash2 size={12} />
            </button>
          </div>
        </div>
        {node.footTag && <div className="node-foot-tag">{node.footTag}</div>}
      </div>
    );
  }

  const tintClass = node.kind === 'sticky' ? `tint-${node.tint || 'obsidian'}` : '';

  return (
    <div
      className={`board-node ${tintClass} ${selected ? 'selected' : ''}`}
      style={{
        left: node.x,
        top: node.y,
        width: node.width,
        height: node.kind === 'photo' ? node.height : undefined,
        minHeight: node.kind === 'sticky' ? node.height : undefined,
      }}
      onPointerDown={(e) => onSelect(e, node.id)}
      onDragOver={(e) => {
        if (node.kind === 'video' || node.kind === 'photo') {
          e.preventDefault();
          setDragOver(true);
        }
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        if (node.kind === 'video') handleDrop(e, 'video');
        if (node.kind === 'photo') handleDrop(e, 'image');
      }}
    >
      {renderPorts()}

      {/* Shared Clean Glassy Header */}
      <div
        className="node-header"
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).tagName !== 'INPUT' && !(e.target as HTMLElement).closest('button')) {
            onStartDrag(e, node.id);
          }
        }}
      >
        <div className="node-icon-box highlight-on-select">{renderNodeIcon(node.icon, node.kind)}</div>
        <div className="node-title-wrap">
          <input
            type="text"
            className="node-title-input"
            value={node.title}
            placeholder={
              node.kind === 'video'
                ? 'Video title (e.g. Uptrend HH/HL)'
                : node.kind === 'photo'
                ? 'Example title'
                : 'Note title'
            }
            onChange={(e) => onUpdate(node.id, { title: e.target.value })}
          />
          <input
            type="text"
            className="node-subtitle-input"
            value={node.subtitle || ''}
            placeholder={
              node.kind === 'video'
                ? 'Add concept label...'
                : node.kind === 'photo'
                ? 'Chart timeframe / note...'
                : 'Subtitle...'
            }
            onChange={(e) => onUpdate(node.id, { subtitle: e.target.value })}
          />
        </div>
        <div className="node-actions">
          {(node.kind === 'video' || node.kind === 'photo') && node.mediaUrl && (
            <>
              <button
                type="button"
                className="mini-icon-btn"
                title="Replace file"
                onClick={() => triggerPick(node.kind === 'video' ? 'video' : 'image')}
              >
                <RefreshCw size={12} />
              </button>
              <button
                type="button"
                className="mini-icon-btn"
                title="Open fullscreen preview"
                onClick={() => onOpenLightbox(node)}
              >
                <Maximize2 size={12} />
              </button>
            </>
          )}
          <button
            type="button"
            className="mini-icon-btn"
            title="Duplicate"
            onClick={() => onDuplicate(node.id)}
          >
            <Copy size={12} />
          </button>
          <button
            type="button"
            className="mini-icon-btn danger"
            title="Delete"
            onClick={() => onDelete(node.id)}
          >
            <Trash2 size={12} />
          </button>
        </div>
      </div>

      {/* Hidden file input for browser mode */}
      {(node.kind === 'video' || node.kind === 'photo') && (
        <input
          ref={fileInputRef}
          type="file"
          accept={node.kind === 'video' ? 'video/mp4,video/webm,video/quicktime,video/*' : 'image/*'}
          style={{ display: 'none' }}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onUploadMedia(node.id, node.kind === 'video' ? 'video' : 'image', file);
            e.target.value = '';
          }}
        />
      )}

      {/* VIDEO NODE BODY */}
      {node.kind === 'video' && (
        <>
          <div className="video-stage">
            {node.mediaUrl ? (
              <video
                ref={videoRef}
                src={node.mediaUrl}
                playsInline
                muted={muted}
                loop={loop}
                onClick={togglePlay}
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
                style={{ cursor: 'pointer' }}
              />
            ) : (
              <div
                className={`media-dropzone ${dragOver ? 'drag-over' : ''}`}
                onClick={() => triggerPick('video')}
              >
                <div className="dropzone-icon">
                  <Upload size={17} />
                </div>
                <div className="dropzone-title">Upload explanation video</div>
                <div className="dropzone-sub">Drag & drop or click · MP4, MOV, WebM</div>
              </div>
            )}
          </div>

          {node.mediaUrl && (
            <div className="video-controls" onPointerDown={(e) => e.stopPropagation()}>
              <input
                type="range"
                className="video-scrubber"
                min={0}
                max={duration || 1}
                step={0.05}
                value={currentTime}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setCurrentTime(val);
                  if (videoRef.current) videoRef.current.currentTime = val;
                }}
              />
              <div className="video-ctrl-row">
                <div className="video-ctrl-left">
                  <button type="button" className="mini-icon-btn" onClick={togglePlay} title={playing ? 'Pause' : 'Play'}>
                    {playing ? <Pause size={13} /> : <Play size={13} />}
                  </button>
                  <button
                    type="button"
                    className="mini-icon-btn"
                    onClick={() => setMuted((m) => !m)}
                    title={muted ? 'Unmute' : 'Mute'}
                  >
                    {muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
                  </button>
                  <span className="video-time">
                    {formatTime(currentTime)} / {formatTime(duration)}
                  </span>
                </div>
                <div className="video-ctrl-right">
                  {node.mediaSize ? (
                    <span className="video-time" style={{ marginRight: 2 }}>
                      {formatFileSize(node.mediaSize)}
                    </span>
                  ) : null}
                  <button
                    type="button"
                    className="mini-icon-btn"
                    style={{ color: loop ? '#f4f4f5' : undefined }}
                    onClick={() => setLoop((l) => !l)}
                    title="Toggle loop"
                  >
                    <Repeat size={12} />
                  </button>
                  <button type="button" className="speed-btn" onClick={cycleSpeed} title="Playback speed">
                    {SPEEDS[speedIdx]}x
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Collapsible Key Notes */}
          <div className="node-notes-body" onPointerDown={(e) => e.stopPropagation()}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: node.notesOpen === false ? 0 : 5,
                cursor: 'pointer',
              }}
              onClick={() => onUpdate(node.id, { notesOpen: node.notesOpen === false ? true : false })}
            >
              <span style={{ fontSize: 10.5, fontFamily: 'var(--font-mono)', color: 'var(--text-faint)' }}>
                Key takeaways
              </span>
              {node.notesOpen === false ? (
                <ChevronDown size={13} color="#71717a" />
              ) : (
                <ChevronUp size={13} color="#71717a" />
              )}
            </div>
            {node.notesOpen !== false && (
              <textarea
                className="node-textarea"
                rows={3}
                value={node.body || ''}
                placeholder="Write concise notes explaining this setup..."
                onChange={(e) => onUpdate(node.id, { body: e.target.value })}
              />
            )}
          </div>
        </>
      )}

      {/* PHOTO EXAMPLE NODE BODY */}
      {node.kind === 'photo' && (
        <div
          className="photo-stage"
          onDoubleClick={() => {
            if (node.mediaUrl) onOpenLightbox(node);
          }}
        >
          {node.mediaUrl ? (
            <>
              <img src={node.mediaUrl} alt={node.title} draggable={false} />
              <div className="photo-caption-bar">
                <span className="photo-badge">{node.mediaName || 'chart example'}</span>
                <button
                  type="button"
                  className="mini-icon-btn"
                  style={{ background: 'rgba(15,15,18,0.72)' }}
                  title="Zoom photo"
                  onClick={() => onOpenLightbox(node)}
                >
                  <Maximize2 size={12} />
                </button>
              </div>
            </>
          ) : (
            <div
              className={`media-dropzone ${dragOver ? 'drag-over' : ''}`}
              onClick={() => triggerPick('image')}
            >
              <div className="dropzone-icon">
                <ImageIcon size={17} />
              </div>
              <div className="dropzone-title">Upload chart screenshot</div>
              <div className="dropzone-sub">Drag & drop or click · PNG, JPG, WebP</div>
            </div>
          )}
        </div>
      )}

      {/* GLASSY BLACK STICKY NOTE BODY */}
      {node.kind === 'sticky' && (
        <>
          <div style={{ padding: '10px 12px', minHeight: 82 }} onPointerDown={(e) => e.stopPropagation()}>
            <textarea
              className={`node-textarea ${node.mono ? 'mono' : ''}`}
              rows={Math.max(4, (node.body || '').split('\n').length)}
              value={node.body || ''}
              placeholder="Write your trading rules, entry checklist, or confluences..."
              onChange={(e) => onUpdate(node.id, { body: e.target.value })}
            />
          </div>
          <div className="sticky-footer" onPointerDown={(e) => e.stopPropagation()}>
            <div className="tint-dots">
              {TINT_OPTIONS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`tint-dot ${(node.tint || 'obsidian') === t.id ? 'active' : ''}`}
                  style={{ background: t.swatch }}
                  title={t.label}
                  onClick={() => onUpdate(node.id, { tint: t.id })}
                />
              ))}
            </div>
            <button
              type="button"
              className="speed-btn"
              title="Toggle monospace / sans font"
              onClick={() => onUpdate(node.id, { mono: !node.mono })}
              style={{
                color: node.mono ? '#f4f4f5' : undefined,
                borderColor: node.mono ? 'rgba(255,255,255,0.28)' : undefined,
              }}
            >
              {node.mono ? 'Mono' : 'Sans'}
            </button>
          </div>
        </>
      )}

      {node.footTag && <div className="node-foot-tag">{node.footTag}</div>}

      {/* Resize corner handle */}
      <div
        className="resize-handle"
        onPointerDown={(e) => {
          e.stopPropagation();
          onStartResize(e, node.id);
        }}
      />
    </div>
  );
};
