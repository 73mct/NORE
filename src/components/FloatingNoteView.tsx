import React from 'react';
import { Video, Check, FileText } from 'lucide-react';
import type { FloatingNoteConfig } from '../types';

export const createDefaultFloatingNote = (): FloatingNoteConfig => ({
  style: 'agenda',
  size: 'standard',
  opacity: 0.96,
  alwaysOnTop: true,
  headerBold: 'Saturday',
  headerMuted: 'December 26, 2026',
  sections: [
    {
      id: 'sec-sessions',
      prefix: 'You have',
      boldLabel: '3 sessions',
      suffix: 'to watch today',
      items: [
        { id: 'item-1', text: 'London Open liquidity check', highlight: '8:00 AM', icon: 'video', done: false },
        { id: 'item-2', text: 'NY AM killzone entry review', highlight: '2:30 PM', icon: 'video', done: false },
        { id: 'item-3', text: 'Focus review & journal recap', highlight: '5:00 PM', icon: 'circle', done: false },
      ],
    },
    {
      id: 'sec-rules',
      prefix: 'You have',
      boldLabel: '5 rules',
      suffix: 'active',
      items: [
        { id: 'item-4', text: 'Confirm HTF uptrend (HH & HL)', icon: 'circle', done: false },
        { id: 'item-5', text: 'Wait for clean BOS body close', icon: 'circle', done: false },
        { id: 'item-6', text: 'Mark unmitigated demand zone', icon: 'circle', done: false },
        { id: 'item-7', text: 'Risk max 1% per trade setup', icon: 'circle', done: false },
        { id: 'item-8', text: 'Log chart screenshot in 73', icon: 'circle', done: false },
      ],
    },
  ],
  cardContext: 'NY Session Plan · 73',
  cardEyebrow: 'Market Structure',
  cardTimestamp: 'Active Now',
  cardTitle: 'Uptrend Only.',
  cardBody:
    'Price is printing clean higher highs and higher lows on the 1H.\n\nWait for a pullback into the unmitigated demand zone after BOS confirmation before taking any entry. No chasing candles.',
  cardFooterTag: '73 Floating Note',
});

interface FloatingNoteViewProps {
  config: FloatingNoteConfig;
  onToggleItem?: (sectionId: string, itemId: string) => void;
  onMenuClick?: () => void;
  isNativeWindow?: boolean;
}

export const FloatingNoteView: React.FC<FloatingNoteViewProps> = ({
  config,
  onToggleItem,
  onMenuClick,
  isNativeWindow = false,
}) => {
  const dragStyle = isNativeWindow ? ({ WebkitAppRegion: 'drag' } as React.CSSProperties) : undefined;
  const noDragStyle = isNativeWindow ? ({ WebkitAppRegion: 'no-drag' } as React.CSSProperties) : undefined;

  if (config.style === 'card') {
    // Style 2 — Clean matte charcoal frosted card matching reference image 2
    return (
      <div
        className={`float-card-v2 size-${config.size}`}
        style={{
          opacity: isNativeWindow ? 1 : config.opacity,
          ...dragStyle,
        }}
      >
        <div className="float-v2-topbar">
          <div className="float-v2-context">
            <FileText size={12} strokeWidth={1.8} />
            <span>{config.cardContext || '73 Note'}</span>
          </div>
          <button
            type="button"
            className="float-v2-dotbtn"
            style={noDragStyle}
            title="Edit in 73"
            onClick={(e) => {
              e.stopPropagation();
              onMenuClick?.();
            }}
          >
            •••
          </button>
        </div>

        <div className="float-v2-content">
          <div className="float-v2-meta-row">
            <span className="float-v2-eyebrow">{config.cardEyebrow}</span>
            <span className="float-v2-time">{config.cardTimestamp}</span>
          </div>
          <div className="float-v2-title">{config.cardTitle}</div>
          <div className="float-v2-body">{config.cardBody}</div>
          {config.cardFooterTag && (
            <div className="float-v2-footer">{config.cardFooterTag}</div>
          )}
        </div>
      </div>
    );
  }

  // Style 1 — Pure Obsidian Agenda card matching reference image 1 (zero toolbars, ultra clean)
  return (
    <div
      className={`float-agenda-v1 size-${config.size}`}
      style={{
        opacity: isNativeWindow ? 1 : config.opacity,
        ...dragStyle,
      }}
    >
      <div className="float-v1-header">
        <div className="float-v1-title">
          <strong>{config.headerBold}</strong>{' '}
          <span>{config.headerMuted}</span>
        </div>
        <button
          type="button"
          className="float-v1-dots"
          style={noDragStyle}
          title="Edit in 73"
          onClick={(e) => {
            e.stopPropagation();
            onMenuClick?.();
          }}
        >
          <span />
          <span />
          <span />
        </button>
      </div>

      <div className="float-v1-sections">
        {config.sections.map((sec) => (
          <div key={sec.id} className="float-v1-section">
            <div className="float-v1-section-label">
              {sec.prefix} <strong>{sec.boldLabel}</strong> {sec.suffix}
            </div>
            <div className="float-v1-list">
              {sec.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`float-v1-row ${item.done ? 'done' : ''}`}
                  style={noDragStyle}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleItem?.(sec.id, item.id);
                  }}
                >
                  <span className="float-v1-icon">
                    {item.icon === 'video' ? (
                      <Video size={13} strokeWidth={1.8} />
                    ) : (
                      <span className={`float-v1-circle ${item.done ? 'checked' : ''}`}>
                        {item.done && <Check size={9} strokeWidth={3} />}
                      </span>
                    )}
                  </span>
                  <span className="float-v1-text">
                    {item.text}
                    {item.highlight ? (
                      <>
                        {' '}
                        <span className="float-v1-time">at {item.highlight}</span>
                      </>
                    ) : null}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
