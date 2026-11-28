import { useEffect, useRef } from 'react';
import { MediaLibrary } from './components/MediaLibrary';
import { Preview } from './components/Preview';
import { Timeline } from './components/Timeline';
import { Toolbar } from './components/Toolbar';
import { Inspector } from './components/Inspector';
import { EditorProvider, useEditor } from './store';
import { projectDuration } from './types';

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

export function App(): React.ReactElement {
  return (
    <EditorProvider>
      <div className="app">
        <Toolbar />
        <main className="workspace">
          <MediaLibrary />
          <Preview />
          <Inspector />
        </main>
        <Timeline />
        <StatusBar />
        <KeyboardShortcuts />
      </div>
    </EditorProvider>
  );
}
