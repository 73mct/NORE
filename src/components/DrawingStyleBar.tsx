import React from 'react';
import { MoveHorizontal, ArrowRight, Minus, Trash2 } from 'lucide-react';
import type { DrawSettings, StrokeStyle, ToolMode } from '../types';

const SWATCHES = [
  { color: '#f4f4f5', label: 'White' },
  { color: '#a1a1aa', label: 'Silver' },
  { color: '#71717a', label: 'Slate' },
  { color: '#6ee7b7', label: 'Bullish Emerald' },
  { color: '#fca5a5', label: 'Bearish Coral' },
  { color: '#fde68a', label: 'Liquidity Amber' },
  { color: '#93c5fd', label: 'Level Blue' },
];

const WIDTH_PRESETS = [1.5, 3, 5, 10];

interface DrawingStyleBarProps {
  tool: ToolMode;
  settings: DrawSettings;
  onChange: (patch: Partial<DrawSettings>) => void;
  onClearDrawings: () => void;
  drawingCount: number;
}

export const DrawingStyleBar: React.FC<DrawingStyleBarProps> = ({
  tool,
  settings,
  onChange,
  onClearDrawings,
  drawingCount,
}) => {
  const isShape = tool === 'rect' || tool === 'ellipse';
  const isLineOrArrow = tool === 'line' || tool === 'arrow';

  return (
    <div className="tool-style-bar" onPointerDown={(e) => e.stopPropagation()}>
      {/* Color swatches */}
      <div className="style-group">
        {SWATCHES.map((s) => (
          <button
            key={s.color}
            type="button"
            className={`color-swatch ${settings.color.toLowerCase() === s.color.toLowerCase() ? 'active' : ''}`}
            style={{ background: s.color }}
            title={s.label}
            onClick={() => onChange({ color: s.color })}
          />
        ))}
        <input
          type="color"
          className="color-input-native"
          value={settings.color}
          title="Custom color"
          onChange={(e) => onChange({ color: e.target.value })}
        />
      </div>

      <div className="style-divider" />

      {/* Stroke width presets & slider */}
      <div className="style-group">
        {WIDTH_PRESETS.map((w) => (
          <button
            key={w}
            type="button"
            className={`seg-btn ${Math.abs(settings.strokeWidth - w) < 0.3 ? 'active' : ''}`}
            onClick={() => onChange({ strokeWidth: w })}
            title={`Stroke width ${w}px`}
          >
            <span
              style={{
                width: 14,
                height: Math.max(1.5, Math.min(7, w * 0.7)),
                background: 'currentColor',
                borderRadius: 99,
                display: 'block',
              }}
            />
          </button>
        ))}
        <input
          type="range"
          min={1}
          max={22}
          step={0.5}
          value={settings.strokeWidth}
          onChange={(e) => onChange({ strokeWidth: Number(e.target.value) })}
          className="range-slider"
          title="Stroke thickness"
        />
        <span className="style-label">{settings.strokeWidth}px</span>
      </div>

      <div className="style-divider" />

      {/* Opacity */}
      <div className="style-group">
        <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>Opacity</span>
        <input
          type="range"
          min={0.15}
          max={1}
          step={0.05}
          value={settings.opacity}
          onChange={(e) => onChange({ opacity: Number(e.target.value) })}
          className="range-slider"
          style={{ width: 52 }}
        />
        <span className="style-label">{Math.round(settings.opacity * 100)}%</span>
      </div>

      <div className="style-divider" />

      {/* Stroke style */}
      <div className="style-group">
        {(['solid', 'dashed', 'dotted'] as StrokeStyle[]).map((st) => (
          <button
            key={st}
            type="button"
            className={`seg-btn ${settings.style === st ? 'active' : ''}`}
            onClick={() => onChange({ style: st })}
            title={`${st} line`}
          >
            <Minus
              size={14}
              style={{
                borderBottom: st === 'dashed' ? '1.5px dashed currentColor' : st === 'dotted' ? '1.5px dotted currentColor' : undefined,
                opacity: st === 'solid' ? 1 : 0.85,
              }}
            />
            {st.slice(0, 1).toUpperCase()}
          </button>
        ))}
      </div>

      {/* Extra fill control for Order Block / FVG boxes */}
      {isShape && (
        <>
          <div className="style-divider" />
          <div className="style-group">
            <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>Fill</span>
            <input
              type="range"
              min={0}
              max={0.45}
              step={0.02}
              value={settings.fillOpacity}
              onChange={(e) => onChange({ fillOpacity: Number(e.target.value) })}
              className="range-slider"
              style={{ width: 46 }}
            />
            <span className="style-label">{Math.round(settings.fillOpacity * 100)}%</span>
          </div>
        </>
      )}

      {/* Extra arrowhead toggle for lines/arrows */}
      {isLineOrArrow && tool === 'arrow' && (
        <>
          <div className="style-divider" />
          <div className="style-group">
            <button
              type="button"
              className={`seg-btn ${!settings.bothArrows ? 'active' : ''}`}
              onClick={() => onChange({ bothArrows: false })}
              title="Single arrow"
            >
              <ArrowRight size={13} />
            </button>
            <button
              type="button"
              className={`seg-btn ${settings.bothArrows ? 'active' : ''}`}
              onClick={() => onChange({ bothArrows: true })}
              title="Double arrow"
            >
              <MoveHorizontal size={13} />
            </button>
          </div>
        </>
      )}

      {drawingCount > 0 && (
        <>
          <div className="style-divider" />
          <button
            type="button"
            className="seg-btn"
            style={{ color: '#fca5a5' }}
            onClick={onClearDrawings}
            title="Clear all drawings on this board"
          >
            <Trash2 size={13} />
          </button>
        </>
      )}
    </div>
  );
};
