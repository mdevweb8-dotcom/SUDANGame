import { useEffect, useState } from 'react';

export interface ViewportLayoutState {
  width: number;
  height: number;
  isLandscape: boolean;
  isCompactHeight: boolean;
  isSmallScreen: boolean;
  isTouchDevice: boolean;
}

function readViewport(): ViewportLayoutState {
  if (typeof window === 'undefined') {
    return {
      width: 1280,
      height: 720,
      isLandscape: true,
      isCompactHeight: false,
      isSmallScreen: false,
      isTouchDevice: false,
    };
  }
  const width = window.innerWidth;
  const height = window.innerHeight;
  const isTouchDevice =
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    window.matchMedia?.('(pointer: coarse)').matches;
  return {
    width,
    height,
    isLandscape: width > height,
    isCompactHeight: height <= 480,
    isSmallScreen: width < 640,
    isTouchDevice: Boolean(isTouchDevice),
  };
}

export function useViewportLayout(): ViewportLayoutState {
  const [layout, setLayout] = useState<ViewportLayoutState>(readViewport);

  useEffect(() => {
    const update = () => {
      const next = readViewport();
      setLayout((prev) =>
        prev.width === next.width &&
        prev.height === next.height &&
        prev.isLandscape === next.isLandscape &&
        prev.isCompactHeight === next.isCompactHeight &&
        prev.isSmallScreen === next.isSmallScreen &&
        prev.isTouchDevice === next.isTouchDevice
          ? prev
          : next
      );
    };
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);

  return layout;
}
