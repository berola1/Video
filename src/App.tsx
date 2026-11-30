import { useEffect, useRef, useState } from 'react';
import { MediaLibrary } from './components/MediaLibrary';
import { Preview } from './components/Preview';
import { Timeline } from './components/Timeline';
import { Toolbar } from './components/Toolbar';
import { Inspector } from './components/Inspector';
import { EditorProvider, useEditor } from './store';
import { loadProject, loadStoredAssets, saveProject } from './media/storage';
import { ensureEl } from './media/registry';
import { unlockMedia } from './engine/render';
import { resumeAudio } from './media/audioContext';
import { projectDuration } from './types';

function Persistence(): null {
  const { state, dispatch } = useEditor();
  const restoredRef = useRef(false);
  useEffect(() => {
    for (const asset of state.assets) ensureEl(asset);
  }, [state.assets]);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const assets = await loadStoredAssets();
      const project = loadProject();
      if (cancelled) return;
      dispatch({ type: 'restore-project', assets, project });
      restoredRef.current = true;
    })();
    return () => {
      cancelled = true;
    };
  }, [dispatch]);
  useEffect(() => {
    if (!restoredRef.current) return;
    saveProject({ clips: state.clips, tracks: state.tracks, zoom: state.zoom, aspect: state.aspect });
  }, [state.clips, state.tracks, state.zoom, state.aspect]);
  return null;
}

function KeyboardShortcuts(): React.ReactElement | null {
  const { state, dispatch, timeRef } = useEditor();
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') return;
      const s = stateRef.current;
      if (e.code === 'Space') {
        e.preventDefault();
        if (!s.playing) {
          resumeAudio();
          unlockMedia(s.clips);
        }
        dispatch({ type: 'set-playing', playing: !s.playing });
      } else if (e.key === 's' || e.key === 'S') {
        if (s.selectedId) dispatch({ type: 'split-clip', id: s.selectedId, time: timeRef.current });
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (s.selectedId) dispatch({ type: 'delete-clip', id: s.selectedId });
      } else if (e.key === 'ArrowLeft') {
        timeRef.current = Math.max(0, timeRef.current - (e.shiftKey ? 1 : 1 / 30));
      } else if (e.key === 'ArrowRight') {
        timeRef.current = timeRef.current + (e.shiftKey ? 1 : 1 / 30);
      } else if (e.key === 'Home') {
        timeRef.current = 0;
      } else if (e.key === 'End') {
        timeRef.current = projectDuration(s.clips);
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'd') {
        e.preventDefault();
        if (s.selectedId) dispatch({ type: 'duplicate-clip', id: s.selectedId });
      } else if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')) {
        e.preventDefault();
        dispatch({ type: e.shiftKey ? 'redo' : 'undo' });
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'y') {
        e.preventDefault();
        dispatch({ type: 'redo' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dispatch, timeRef]);
  return null;
}

function StatusBar(): React.ReactElement {
  const { state } = useEditor();
  const dur = projectDuration(state.clips);
  return (
    <footer className="status-bar">
      {state.clips.length} Clips · Länge {dur.toFixed(1)}s · {state.assets.length} Medien
    </footer>
  );
}

function useIsMobile(): boolean {
  const [mobile, setMobile] = useState(() => window.matchMedia('(max-width: 820px)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 820px)');
    const onChange = () => setMobile(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return mobile;
}

function MobileWorkspace(): React.ReactElement {
  const [tab, setTab] = useState<'media' | 'inspector'>('media');
  const { state } = useEditor();
  const lastSelected = useRef<string | null>(null);
  if (state.selectedId && state.selectedId !== lastSelected.current) {
    lastSelected.current = state.selectedId;
    if (tab !== 'inspector') setTab('inspector');
  }
  return (
    <>
      <Preview />
      <div className="mobile-sheet">
        <div className="mobile-tabs">
          <button
            className={tab === 'media' ? 'active' : ''}
            onClick={() => setTab('media')}
          >
            📁 Medien
          </button>
          <button
            className={tab === 'inspector' ? 'active' : ''}
            onClick={() => setTab('inspector')}
          >
            ⚙ Eigenschaften
          </button>
        </div>
        <div className="mobile-content">
          {tab === 'media' ? <MediaLibrary /> : <Inspector />}
        </div>
      </div>
    </>
  );
}

export function App(): React.ReactElement {
  const isMobile = useIsMobile();
  return (
    <EditorProvider>
      <div className="app">
        <Toolbar />
        {isMobile ? (
          <main className="workspace mobile">
            <MobileWorkspace />
          </main>
        ) : (
          <main className="workspace">
            <MediaLibrary />
            <Preview />
            <Inspector />
          </main>
        )}
        <Timeline />
        <StatusBar />
        <KeyboardShortcuts />
        <Persistence />
      </div>
    </EditorProvider>
  );
}
