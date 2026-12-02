import { useCallback, useRef, useState } from 'react';
import type { TabletPaneTab } from '../types/ide';

export type TabletWorkspaceDestination = 'editor' | TabletPaneTab;

interface WorkspaceReturnState {
  split: boolean;
  activePane: TabletWorkspaceDestination;
}

export function useTabletWorkspace() {
  const [split, setSplitState] = useState(true);
  const splitRef = useRef(split);
  const [activePane, setActivePane] = useState<TabletWorkspaceDestination>('terminal');
  // Keep the complete workbench state from immediately before entering the
  // file manager. File selection must return to that exact editor/terminal
  // arrangement, not merely flip the split boolean back on.
  const returnStateRef = useRef<WorkspaceReturnState | null>(null);

  const setSplit = useCallback((next: boolean | ((current: boolean) => boolean)) => {
    const resolved = typeof next === 'function' ? next(splitRef.current) : next;
    splitRef.current = resolved;
    setSplitState(resolved);
  }, []);

  const navigate = useCallback((destination: TabletWorkspaceDestination) => {
    if (destination === 'files') {
      returnStateRef.current = {
        split: splitRef.current,
        activePane,
      };
    }
    setActivePane(destination);
    setSplit(false);
  }, [activePane, setSplit]);

  const restoreWorkspaceAfterNavigation = useCallback(() => {
    const saved = returnStateRef.current;
    returnStateRef.current = null;
    if (!saved) return;
    setActivePane(saved.activePane);
    setSplit(saved.split);
  }, [setSplit]);

  const focusOutput = useCallback((pane: 'terminal' | 'browser' = 'terminal') => {
    setActivePane(pane);
    setSplit(true);
  }, []);

  const toggleSplit = useCallback(() => {
    setSplit((current) => {
      if (current) {
        setActivePane('editor');
        return false;
      }
      setActivePane((pane) => pane === 'editor' ? 'terminal' : pane);
      return true;
    });
  }, [setSplit]);

  return {
    split,
    activePane,
    setActivePane,
    setSplit,
    navigate,
    restoreWorkspaceAfterNavigation,
    focusOutput,
    toggleSplit,
  };
}
