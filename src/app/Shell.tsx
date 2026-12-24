import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { AppFrame, RightPanelFrame } from './layout';
import { AppRoutes } from './routes';
import { SidebarContainer } from './SidebarContainer';
import { HeaderContainer } from './HeaderContainer';
import { RightPanel } from './RightPanel';
import { RegionBoundary } from './RegionBoundary';
import { useLayoutState } from './useLayoutState';
import { actionFor, isTyping, isModalOpen } from './keymap';
import { useKeymap } from './useKeymap';
import { emitUiEvent } from './uiEvents';
import { CommandContext } from './CommandContext';
import { CommandPalette } from '../features/palette/CommandPalette';
import { SettingsDialog } from '../features/settings/SettingsDialog';
import { DevToolbar } from './DevToolbar';
import { toast } from '../design';
import type { ShellServices } from './bootstrap';
import type { SettingsSection } from './context';
import './shell.css';
export function Shell({ services }: { services: ShellServices }) {
  const { platform, repos } = services;
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const { state, update, ready } = useLayoutState();
  const [palette, setPalette] = useState(false);
  const [panelOverride, setPanelOverride] = useState<{ route: string; open: boolean } | null>(null);
  const [narrow, setNarrow] = useState(() => window.innerWidth < 1280);
  useEffect(() => {
    const resize = () => setNarrow(window.innerWidth < 1280);
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);
  useEffect(() => {
    setPanelOverride(null);
  }, [location.pathname, narrow]);
  const isBoard = ['/tasks', '/team', '/trash'].includes(location.pathname);
  const contextualPanel = isBoard || narrow;
  const requestedPanel = params.get('panel');
  const panelTab = ['graph', 'ask', 'links'].includes(requestedPanel ?? '') ? requestedPanel : null;
  const panelOpen =
    !!panelTab || (contextualPanel ? panelOverride?.route === location.pathname && panelOverride.open : state.open);
  const togglePanel = useCallback(() => {
    const open = !panelOpen;
    if (panelTab) {
      const next = new URLSearchParams(params);
      next.delete('panel');
      setParams(next, { replace: true });
    }
    if (contextualPanel) setPanelOverride({ route: location.pathname, open });
    else update({ open });
  }, [panelOpen, panelTab, params, setParams, contextualPanel, location.pathname, update]);
  const settings = useCallback(
    (section = 'general') => {
      const next = new URLSearchParams(location.search);
      next.set('settings', section);
      setParams(next);
    },
    [location.search, setParams],
  );
  const command = useCallback(
    (action: string) => {
      async function run() {
        if (action.startsWith('/')) {
          navigate(action);
          return;
        }
        const noteId = location.pathname.startsWith('/note/') ? location.pathname.split('/')[2] : null;
        switch (action) {
          case 'sidebar':
            update({ sidebar: !state.sidebar });
            break;
          case 'panel':
            togglePanel();
            break;
          case 'palette':
            setPalette(true);
            break;
          case 'back':
            navigate(-1);
            break;
          case 'forward':
            navigate(1);
            break;
          case 'settings':
            settings();
            break;
          case 'new-task':
            if (['/tasks', '/team'].includes(location.pathname)) emitUiEvent('basquiat:quick-add-task', {});
            else await platform.capture.show('task');
            break;
          case 'ai-command':
            emitUiEvent('basquiat:focus-command', {});
            break;
          case 'find':
            emitUiEvent('basquiat:find', {});
            break;
          case 'ask': {
            // Open the right panel on Ask AI and focus its composer (DESIGN §8.6).
            const next = new URLSearchParams(location.search);
            next.set('panel', 'ask');
            setParams(next, { replace: true });
            if (!contextualPanel) update({ open: true, tab: 'ask' });
            setTimeout(() => emitUiEvent('basquiat:focus-ask', {}), 0);
            break;
          }
          case 'new-note': {
            const note = await repos.notes.create({ bodyMd: '', source: 'editor', enqueueClassify: false });
            navigate(`/note/${note.id}?focus=title`);
            break;
          }
          case 'export':
            if (noteId) {
              const file = await repos.exporter.noteMarkdown(noteId);
              await platform.files.saveText({ defaultName: file.fileName, content: file.content });
            }
            break;
          case 'reorganize':
            if (noteId) {
              const note = await repos.notes.get(noteId);
              if (note?.aiExcluded) {
                toast({ message: 'Private notes are excluded from AI' });
                break;
              }
              await repos.jobs.enqueue('classify', noteId);
              toast({ message: 'Queued for organization' });
            }
            break;
        }
      }
      void run().catch(() => toast({ message: 'Could not complete action', tone: 'warning' }));
    },
    [location.pathname, navigate, platform, repos, settings, state.sidebar, togglePanel, update],
  );
  const keymap = useKeymap();
  const keymapRef = useRef(keymap);
  keymapRef.current = keymap;
  useEffect(() => {
    // The one in-app shortcut listener (PRODUCT §13); note-scoped actions reach the note view as UI events.
    const listener = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || isModalOpen()) return;
      const action = actionFor(event, keymapRef.current, isTyping(event.target));
      if (action) {
        event.preventDefault();
        command(action);
      }
    };
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, [command]);
  const section = params.get('settings');
  const validSection = ['general', 'shortcuts', 'ai', 'categories', 'team', 'data'].includes(section ?? '')
    ? (section as SettingsSection)
    : 'general';
  if (!ready) return <div className="p-8 text-body text-fg-3">Opening workspace…</div>;
  return (
    <CommandContext.Provider value={command}>
      <AppFrame
        className={`shell-page ${platform.kind === 'web' ? 'shell-web' : ''}`}
        sidebarCollapsed={state.sidebar}
        sidebar={
          <RegionBoundary name="sidebar">
            <SidebarContainer state={state} update={update} onSearch={() => setPalette(true)} onSettings={settings} />
          </RegionBoundary>
        }
        header={
          <RegionBoundary name="header">
            <HeaderContainer
              onPanel={togglePanel}
              onExport={() => command('export')}
              onNew={() => command(['/tasks', '/team'].includes(location.pathname) ? 'new-task' : 'new-note')}
            />
          </RegionBoundary>
        }
        rightPanel={
          location.pathname !== '/graph' && (
            <RightPanelFrame
              width={state.width}
              onWidthChange={(width) => update({ width })}
              open={!!panelOpen}
              onClose={togglePanel}
            >
              <RegionBoundary key={location.pathname} name="right panel">
                <RightPanel
                  tab={panelTab ?? state.tab}
                  onTabChange={(tab) => {
                    update({ tab });
                    if (panelTab) {
                      const next = new URLSearchParams(params);
                      next.set('panel', tab);
                      setParams(next, { replace: true });
                    }
                  }}
                />
              </RegionBoundary>
            </RightPanelFrame>
          )
        }
      >
        <RegionBoundary key={location.pathname} name="page">
          <AppRoutes />
        </RegionBoundary>
      </AppFrame>
      <CommandPalette open={palette} onOpenChange={setPalette} />
      {section && (
        <SettingsDialog
          section={validSection}
          onSectionChange={settings}
          onClose={() => {
            const next = new URLSearchParams(params);
            next.delete('settings');
            setParams(next);
          }}
        />
      )}
      <DevToolbar platform={platform} />
    </CommandContext.Provider>
  );
}
