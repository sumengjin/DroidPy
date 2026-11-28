import { useEffect, useState } from 'react';
import type { DeviceClass } from '../types/ide';

export interface DeviceLayoutInfo {
  deviceClass: DeviceClass;
  isLandscape: boolean;
  width: number;
  height: number;
}

/**
 * Android adaptive window policy.
 * Layout follows the available app window (including multi-window), while
 * physical orientation is used to avoid keyboard/IME resize remounts.
 */
export const ADAPTIVE_LAYOUT_BREAKPOINTS = Object.freeze({
  compactMaxWidth: 599,
  compactTouchMinSide: 520,
  landscapePhoneMaxWidth: 979,
});

function computeLayout(): DeviceLayoutInfo {
  if (typeof window === 'undefined') {
    return { deviceClass: 'phone', isLandscape: false, width: 390, height: 844 };
  }

  const width = Math.round(window.innerWidth);
  const height = Math.round(window.innerHeight);
  const screenWidth = window.screen.width || width;
  const screenHeight = window.screen.height || height;
  const orientationType = window.screen.orientation?.type;
  const isLandscape = orientationType
    ? orientationType.startsWith('landscape')
    : screenWidth > screenHeight;
  const minScreenSide = Math.min(screenWidth, screenHeight);
  const coarsePointer = window.matchMedia('(pointer: coarse)').matches;

  // Compact windows use the phone information architecture. A wide phone in
  // landscape remains a phone; a tablet keeps the workbench in portrait too.
  const compactWindow = width <= ADAPTIVE_LAYOUT_BREAKPOINTS.compactMaxWidth;
  const landscapePhone = coarsePointer
    && minScreenSide < ADAPTIVE_LAYOUT_BREAKPOINTS.compactTouchMinSide
    && width <= ADAPTIVE_LAYOUT_BREAKPOINTS.landscapePhoneMaxWidth;

  return {
    deviceClass: compactWindow || landscapePhone ? 'phone' : 'tablet',
    isLandscape,
    width,
    height,
  };
}

export function useDeviceLayout(): DeviceLayoutInfo {
  const [layout, setLayout] = useState<DeviceLayoutInfo>(computeLayout);

  useEffect(() => {
    const sync = () => {
      const next = computeLayout();
      setLayout((current) => (
        current.deviceClass === next.deviceClass
        && current.isLandscape === next.isLandscape
        && current.width === next.width
        && current.height === next.height
          ? current
          : next
      ));
    };
    const pointerQuery = window.matchMedia('(pointer: coarse)');
    window.addEventListener('resize', sync);
    window.addEventListener('orientationchange', sync);
    window.screen.orientation?.addEventListener?.('change', sync);
    pointerQuery.addEventListener?.('change', sync);
    return () => {
      window.removeEventListener('resize', sync);
      window.removeEventListener('orientationchange', sync);
      window.screen.orientation?.removeEventListener?.('change', sync);
      pointerQuery.removeEventListener?.('change', sync);
    };
  }, []);

  return layout;
}
