import React from 'react';
import { X, Plus, Trash2, ExternalLink, Video, Circle, Layers, EyeOff } from 'lucide-react';
import type { FloatingNoteConfig, FloatingNoteSize, FloatingNoteStyle } from '../types';
import { FloatingNoteView } from './FloatingNoteView';
import { uid } from '../geometry';

interface FloatingNoteStudioProps {
  config: FloatingNoteConfig;
  isOpenOutside: boolean;
  onChange: (next: FloatingNoteConfig) => void;
  onToggleItem: (sectionId: string, itemId: string) => void;
  onLaunch: () => void;
  onCloseOutside: () => void;
  onCloseModal: () => void;
}

export const FloatingNoteStudio: React.FC<FloatingNoteStudioProps> = ({
  config,
  isOpenOutside,
  onChange,
  onToggleItem,
  onLaunch,
  onCloseOutside,
  onCloseModal,
}) => {
  const updateField = <K extends keyof FloatingNoteConfig>(key: K, value: FloatingNoteConfig[K]) => {
    onChange({ ...config, [key]: value });
  };

  const updateSection = (secId: string, patch: Partial<FloatingNoteConfig['sections'][number]>) => {
    onChange({
      ...config,
      sections: config.sections.map((s) => (s.id === secId ? { ...s, ...patch } : s)),
    });
  };

  const addItem = (secId: string) => {
    onChange({
      ...config,
      sections: config.sections.map((s) =>
        s.id === secId
          ? {
              ...s,
              items: [
                ...s.items,
                { id: uid('fi'), text: 'New rule or task', icon: 'circle', done: false },
              ],
            }
          : s
      ),
    });
  };

  const removeItem = (secId: string, itemId: string) => {
    onChange({
      ...config,
      sections: config.sections.map((s) =>
        s.id === secId ? { ...s, items: s.items.filter((i) => i.id !== itemId) } : s
      ),
    });
  };

  const updateItem = (
    secId: string,
    itemId: string,
    patch: Partial<FloatingNoteConfig['sections'][number]['items'][number]>
  ) => {
    onChange({
      ...config,
      sections: config.sections.map((s) =>
        s.id === secId
          ? { ...s, items: s.items.map((i) => (i.id === itemId ? { ...i, ...patch } : i)) }
          : s
      ),
    });
  };

  return (
    <div className="modal-backdrop" onClick={onCloseModal}>
      <div className="float-studio-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <Layers size={15} color="#f4f4f5" />
            <div>
              <div style={{ fontSize: 13.5, fontWeight: 600 }}>Floating Desktop Note</div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                Customize here, then float cleanly over TradingView or any app on your PC
              </div>
            </div>
          </div>
          <button type="button" className="mini-icon-btn" onClick={onCloseModal}>
            <X size={16} />
          </button>
        </div>

        <div className="float-studio-grid">
          {/* Left: Style Picker & Editor */}
          <div className="float-studio-controls">
            <div className="studio-section-label">Choose Floating Style</div>
            <div className="style-picker-row">
              {(
                [
                  { id: 'agenda', name: 'Style 1 · Obsidian Agenda', sub: 'Pure black, clean checklist' },
                  { id: 'card', name: 'Style 2 · Frosted Card', sub: 'Soft matte card note' },
                ] as { id: FloatingNoteStyle; name: string; sub: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`style-pick-card ${config.style === opt.id ? 'active' : ''}`}
                  onClick={() => updateField('style', opt.id)}
                >
                  <div className="style-pick-title">{opt.name}</div>
                  <div className="style-pick-sub">{opt.sub}</div>
                </button>
              ))}
            </div>

            {/* Common Window Settings */}
            <div className="studio-inline-settings">
              <div>
                <div className="studio-section-label" style={{ marginBottom: 5 }}>Size</div>
                <div style={{ display: 'flex', gap: 4 }}>
                  {(['compact', 'standard', 'tall'] as FloatingNoteSize[]).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      className={`seg-btn ${config.size === sz ? 'active' : ''}`}
                      onClick={() => updateField('size', sz)}
                    >
                      {sz[0].toUpperCase() + sz.slice(1)}
                    </button>
                  ))}
                </div>
              </div>
              <div style={{ flex: 1 }}>
                <div className="studio-section-label" style={{ marginBottom: 5 }}>
                  Opacity · {Math.round(config.opacity * 100)}%
                </div>
                <input
                  type="range"
                  min={0.55}
                  max={1}
                  step={0.02}
                  value={config.opacity}
                  onChange={(e) => updateField('opacity', Number(e.target.value))}
                  className="range-slider"
                  style={{ width: '100%' }}
                />
              </div>
              <label className="studio-toggle">
                <input
                  type="checkbox"
                  checked={config.alwaysOnTop}
                  onChange={(e) => updateField('alwaysOnTop', e.target.checked)}
                />
                <span>Always on top</span>
              </label>
            </div>

            <div className="dropdown-sep" style={{ margin: '10px 0' }} />

            {/* Style-Specific Content Editor */}
            {config.style === 'agenda' ? (
              <div className="studio-fields">
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.4fr', gap: 8 }}>
                  <div>
                    <label className="studio-field-label">Bold Header</label>
                    <input
                      className="studio-input"
                      value={config.headerBold}
                      onChange={(e) => updateField('headerBold', e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="studio-field-label">Date / Subtitle</label>
                    <input
                      className="studio-input"
                      value={config.headerMuted}
                      onChange={(e) => updateField('headerMuted', e.target.value)}
                    />
                  </div>
                </div>

                {config.sections.map((sec) => (
                  <div key={sec.id} className="studio-sec-box">
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6, marginBottom: 8 }}>
                      <input
                        className="studio-input sm"
                        value={sec.prefix}
                        placeholder="You have"
                        onChange={(e) => updateSection(sec.id, { prefix: e.target.value })}
                      />
                      <input
                        className="studio-input sm"
                        value={sec.boldLabel}
                        placeholder="3 rules"
                        onChange={(e) => updateSection(sec.id, { boldLabel: e.target.value })}
                      />
                      <input
                        className="studio-input sm"
                        value={sec.suffix}
                        placeholder="today"
                        onChange={(e) => updateSection(sec.id, { suffix: e.target.value })}
                      />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                      {sec.items.map((item) => (
                        <div key={item.id} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                          <button
                            type="button"
                            className="mini-icon-btn"
                            title="Switch circle / video icon"
                            onClick={() =>
                              updateItem(sec.id, item.id, {
                                icon: item.icon === 'video' ? 'circle' : 'video',
                              })
                            }
                          >
                            {item.icon === 'video' ? <Video size={12} /> : <Circle size={11} />}
                          </button>
                          <input
                            className="studio-input sm"
                            style={{ flex: 1 }}
                            value={item.text}
                            onChange={(e) => updateItem(sec.id, item.id, { text: e.target.value })}
                          />
                          <input
                            className="studio-input sm"
                            style={{ width: 76 }}
                            placeholder="Time"
                            value={item.highlight || ''}
                            onChange={(e) => updateItem(sec.id, item.id, { highlight: e.target.value })}
                          />
                          <button
                            type="button"
                            className="mini-icon-btn danger"
                            onClick={() => removeItem(sec.id, item.id)}
                          >
                            <Trash2 size={11} />
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        className="studio-add-row-btn"
                        onClick={() => addItem(sec.id)}
                      >
                        <Plus size={12} /> Add line
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="studio-fields">
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <div>
                    <label className="studio-field-label">Top Context Label</label>
                    <input
                      className="studio-input"
                      value={config.cardContext}
                      onChange={(e) => updateField('cardContext', e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="studio-field-label">Right Tag / Time</label>
                    <input
                      className="studio-input"
                      value={config.cardTimestamp}
                      onChange={(e) => updateField('cardTimestamp', e.target.value)}
                    />
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <div>
                    <label className="studio-field-label">Eyebrow Subtitle</label>
                    <input
                      className="studio-input"
                      value={config.cardEyebrow}
                      onChange={(e) => updateField('cardEyebrow', e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="studio-field-label">Footer Label</label>
                    <input
                      className="studio-input"
                      value={config.cardFooterTag}
                      onChange={(e) => updateField('cardFooterTag', e.target.value)}
                    />
                  </div>
                </div>
                <div>
                  <label className="studio-field-label">Main Headline</label>
                  <input
                    className="studio-input"
                    value={config.cardTitle}
                    onChange={(e) => updateField('cardTitle', e.target.value)}
                  />
                </div>
                <div>
                  <label className="studio-field-label">Body Text</label>
                  <textarea
                    className="studio-input"
                    rows={5}
                    style={{ resize: 'vertical', lineHeight: 1.5 }}
                    value={config.cardBody}
                    onChange={(e) => updateField('cardBody', e.target.value)}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Right: Live Exact Preview */}
          <div className="float-studio-preview">
            <div className="studio-section-label" style={{ marginBottom: 14 }}>
              Live Preview · Clean &amp; Draggable
            </div>
            <div className="float-preview-stage">
              <FloatingNoteView
                config={config}
                onToggleItem={onToggleItem}
                onMenuClick={() => {}}
              />
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-faint)', textAlign: 'center', marginTop: 12 }}>
              Zero toolbars on the floating window. Drag anywhere to move over other apps.
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 14, width: '100%' }}>
              {isOpenOutside && (
                <button
                  type="button"
                  className="topbar-btn"
                  style={{ height: 36, justifyContent: 'center', flex: 0.7 }}
                  onClick={onCloseOutside}
                >
                  <EyeOff size={13} />
                  Hide
                </button>
              )}
              <button
                type="button"
                className="topbar-btn topbar-btn-primary"
                style={{ height: 36, justifyContent: 'center', flex: 1 }}
                onClick={onLaunch}
              >
                <ExternalLink size={13} />
                {isOpenOutside ? 'Update Floating Note' : 'Float Note Outside 73'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
