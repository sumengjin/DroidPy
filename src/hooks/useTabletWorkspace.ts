import { useCallback, useRef, useState } from 'react';
import type { TabletPaneTab } from '../types/ide';

export type TabletWorkspaceDestination = 'editor' | TabletPaneTab;

export function useTabletWorkspace() {
  const [split, setSplitState] = useState(true);
  const splitRef = useRef(split);
  const splitBeforeNavigationRef = useRef(split);
  const [activePane, setActivePane] = useState<TabletWorkspaceDestination>('terminal');

  const setSplit = useCallback((next: boolean | ((current: boolean) => boolean)) => {
    const resolved = typeof next === 'function' ? next(splitRef.current) : next;
    splitRef.current = resolved;
    setSplitState(resolved);
  }, []);

  const navigate = useCallback((destination: TabletWorkspaceDestination) => {
    splitBeforeNavigationRef.current = splitRef.current;
    setActivePane(destination);
    setSplit(false);
  }, [setSplit]);

  const restoreSplitAfterNavigation = useCallback(() => {
    setSplit(splitBeforeNavigationRef.current);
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
    restoreSplitAfterNavigation,
    focusOutput,
    toggleSplit,
  };
}
