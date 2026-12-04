import React from 'react';
import Orientation from 'react-native-orientation-locker';

import {
  getCurrentScreenOrientation,
  setAutoLandscapeLocked,
} from './orientation';
import {useGamepadConnectedState} from './useGamepadNavigation';

const isLandscapeOrientation = (orientation: string) =>
  orientation === 'LANDSCAPE-LEFT' || orientation === 'LANDSCAPE-RIGHT';

const PORTRAIT_HOLD_MS = 800;

export function useAutoLandscapeOnGamepad(suppressed: boolean) {
  const hasGamepad = useGamepadConnectedState();
  const lockedRef = React.useRef(false);
  const releasedRef = React.useRef(false);
  const armedRef = React.useRef(false);
  const portraitTimerRef = React.useRef<any>(null);

  const clearPortraitTimer = React.useCallback(() => {
    if (portraitTimerRef.current) {
      clearTimeout(portraitTimerRef.current);
      portraitTimerRef.current = null;
    }
  }, []);

  const releaseLock = React.useCallback(() => {
    lockedRef.current = false;
    releasedRef.current = true;
    setAutoLandscapeLocked(false);
    Orientation.unlockAllOrientations();
  }, []);

  React.useEffect(() => {
    if (suppressed) {
      return;
    }

    if (!hasGamepad) {
      releasedRef.current = false;
      armedRef.current = false;
      clearPortraitTimer();
      if (lockedRef.current) {
        lockedRef.current = false;
        setAutoLandscapeLocked(false);
        Orientation.unlockAllOrientations();
      }
      return;
    }

    if (releasedRef.current || lockedRef.current) {
      return;
    }

    lockedRef.current = true;
    setAutoLandscapeLocked(true);

    let cancelled = false;
    getCurrentScreenOrientation().then(orientation => {
      if (cancelled || isLandscapeOrientation(orientation)) {
        return;
      }
      Orientation.lockToLandscape();
    });

    return () => {
      cancelled = true;
    };
  }, [clearPortraitTimer, hasGamepad, suppressed]);

  React.useEffect(() => {
    if (!hasGamepad || suppressed) {
      return;
    }

    const handleDeviceOrientation = (orientation: string) => {
      if (isLandscapeOrientation(orientation)) {
        armedRef.current = true;
        clearPortraitTimer();
        return;
      }

      if (orientation !== 'PORTRAIT') {
        return;
      }

      if (!armedRef.current || releasedRef.current || !lockedRef.current) {
        return;
      }

      if (portraitTimerRef.current) {
        return;
      }

      portraitTimerRef.current = setTimeout(() => {
        portraitTimerRef.current = null;
        if (!armedRef.current || releasedRef.current || !lockedRef.current) {
          return;
        }
        releaseLock();
      }, PORTRAIT_HOLD_MS);
    };

    Orientation.addDeviceOrientationListener(handleDeviceOrientation);

    return () => {
      Orientation.removeDeviceOrientationListener(handleDeviceOrientation);
      clearPortraitTimer();
    };
  }, [clearPortraitTimer, hasGamepad, releaseLock, suppressed]);
}
