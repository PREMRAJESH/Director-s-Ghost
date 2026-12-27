import React, { useState } from 'react';
import { PanelLeftOpen, PanelRightOpen, PanelBottomOpen } from 'lucide-react';
import { useStudio } from '../state/useStudio';
import { PanelSplitter } from '../components/ui/Splitters';
import { ErrorBoundary } from '../components/ui/ErrorBoundary';
import { MediaPoolPanel } from '../components/board/MediaPoolPanel';
import { CenterViewportPanel } from '../components/board/CenterViewportPanel';
import { InspectorPanel } from '../components/board/InspectorPanel';
import { TimelinePanel } from '../components/board/TimelinePanel';

type TabletTab = 'pool' | 'viewport' | 'inspector';

export const BoardPage: React.FC = () => {
  const { boardLayout, updateBoardLayout } = useStudio();
  const [tabletTab, setTabletTab] = useState<TabletTab>('viewport');

  const clampMediaPool = (w: number) => Math.max(200, Math.min(380, w));
  const clampInspector = (w: number) => Math.max(250, Math.min(440, w));
  const clampTimeline = (h: number) => Math.max(130, Math.min(320, h));

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[var(--surface-chrome)]">
      {/* Reduced Tablet Tab Strip (< 860px) */}
      <div className="min-[860px]:hidden h-[30px] shrink-0 bg-[var(--surface-panel)] border-b border-[var(--divider-dark)] px-2 flex items-center gap-1">
        {(['pool', 'viewport', 'inspector'] as TabletTab[]).map((tab) => {
          const active = tabletTab === tab;
          const label =
            tab === 'pool' ? 'Media Pool' : tab === 'viewport' ? 'Viewport' : 'Inspector';
          return (
            <button
              key={tab}
              type="button"
              onClick={() => setTabletTab(tab)}
              className={`flex-1 h-[22px] rounded-[var(--radius-sm)] text-[11px] font-medium cursor-pointer ${
                active
                  ? 'bg-[var(--accent-amber)] text-[#111113] font-semibold'
                  : 'bg-[var(--surface-well)] text-[var(--text-label)]'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Desktop Multi-Pane Dockable Layout (>= 860px) */}
      <div className="hidden min-[860px]:flex flex-1 min-h-0 flex-col overflow-hidden">
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {boardLayout.showMediaPool ? (
            <>
              <div
                style={{ width: `${boardLayout.mediaPoolWidth}px` }}
                className="shrink-0 min-h-0 overflow-hidden"
              >
                <MediaPoolPanel />
              </div>
              <PanelSplitter
                orientation="vertical"
                label="Resize Media Pool"
                onResize={(dx) =>
                  updateBoardLayout({
                    mediaPoolWidth: clampMediaPool(boardLayout.mediaPoolWidth + dx),
                  })
                }
              />
            </>
          ) : (
            /* Visible Collapsed Left Rail for Media Pool */
            <button
              type="button"
              onClick={() => updateBoardLayout({ showMediaPool: true })}
              title="Expand Media Pool"
              aria-label="Expand Media Pool"
              className="w-[28px] shrink-0 bg-[var(--surface-panel)] border-r border-[var(--divider-dark)] hover:bg-[var(--bg-hover)] active:bg-[var(--bg-active)] flex flex-col items-center py-2 gap-3 cursor-pointer"
            >
              <PanelLeftOpen size={15} className="text-[var(--accent-amber)]" />
              <span
                className="font-mono-tech text-[10px] tracking-wider uppercase text-[var(--text-label)]"
                style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
              >
                Media Pool
              </span>
            </button>
          )}

          <div className="flex-1 min-w-0 min-h-0 overflow-hidden">
            <ErrorBoundary label="Board Viewport">
              <CenterViewportPanel />
            </ErrorBoundary>
          </div>

          {boardLayout.showInspector ? (
            <>
              <PanelSplitter
                orientation="vertical"
                label="Resize Inspector"
                onResize={(dx) =>
                  updateBoardLayout({
                    inspectorWidth: clampInspector(boardLayout.inspectorWidth - dx),
                  })
                }
              />
              <div
                style={{ width: `${boardLayout.inspectorWidth}px` }}
                className="shrink-0 min-h-0 overflow-hidden"
              >
                <InspectorPanel />
              </div>
            </>
          ) : (
            /* Visible Collapsed Right Rail for Inspector */
            <button
              type="button"
              onClick={() => updateBoardLayout({ showInspector: true })}
              title="Expand Inspector"
              aria-label="Expand Inspector"
              className="w-[28px] shrink-0 bg-[var(--surface-panel)] border-l border-[var(--divider-dark)] hover:bg-[var(--bg-hover)] active:bg-[var(--bg-active)] flex flex-col items-center py-2 gap-3 cursor-pointer"
            >
              <PanelRightOpen size={15} className="text-[var(--accent-amber)]" />
              <span
                className="font-mono-tech text-[10px] tracking-wider uppercase text-[var(--text-label)]"
                style={{ writingMode: 'vertical-rl' }}
              >
                Inspector
              </span>
            </button>
          )}
        </div>

        {boardLayout.showTimeline ? (
          <>
            <PanelSplitter
              orientation="horizontal"
              label="Resize Timeline"
              onResize={(dy) =>
                updateBoardLayout({
                  timelineHeight: clampTimeline(boardLayout.timelineHeight - dy),
                })
              }
            />
            <div
              style={{ height: `${boardLayout.timelineHeight}px` }}
              className="shrink-0 min-h-0 overflow-hidden"
            >
              <TimelinePanel />
            </div>
          </>
        ) : (
          <button
            type="button"
            onClick={() => updateBoardLayout({ showTimeline: true })}
            title="Expand Timeline"
            aria-label="Expand Timeline"
            className="h-[24px] shrink-0 bg-[var(--surface-panel)] border-t border-[var(--divider-dark)] hover:bg-[var(--bg-hover)] active:bg-[var(--bg-active)] px-2.5 flex items-center gap-2 text-[11px] font-mono-tech text-[var(--text-label)] cursor-pointer"
          >
            <PanelBottomOpen size={14} className="text-[var(--accent-amber)]" />
            <span>TIMELINE (COLLAPSED — CLICK TO EXPAND)</span>
          </button>
        )}
      </div>

      {/* Tablet Single-Pane + Bottom Timeline (< 860px) */}
      <div className="flex min-[860px]:hidden flex-1 min-h-0 flex-col overflow-hidden">
        <div className="flex-1 min-h-0 overflow-hidden">
          {tabletTab === 'pool' && <MediaPoolPanel />}
          {tabletTab === 'viewport' && (
            <ErrorBoundary label="Board Viewport">
              <CenterViewportPanel />
            </ErrorBoundary>
          )}
          {tabletTab === 'inspector' && <InspectorPanel />}
        </div>
        {boardLayout.showTimeline && (
          <div className="h-[168px] shrink-0 border-t border-[var(--divider-dark)] overflow-hidden">
            <TimelinePanel />
          </div>
        )}
      </div>
    </div>
  );
};
