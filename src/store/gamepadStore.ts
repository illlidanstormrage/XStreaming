import {storage} from './mmkv';
import {getSettings as getLocalSettings} from './settingStore';
import {debugFactory} from '../utils/debug';
const log = debugFactory('gamepadStore');

const STORE_KEY = 'user.vgamepad';

const defaultSettings: any = {};

export const saveSettings = (name: string, params: any) => {
  log.info('SaveSettings:', name, JSON.stringify(params));
  let settings: any = storage.getString(STORE_KEY);

  if (!settings) {
    settings = {};
  } else {
    try {
      settings = JSON.parse(settings);
    } catch (e) {
      settings = {};
    }
  }

  settings[name] = params;

  storage.set(STORE_KEY, JSON.stringify(settings));
};

export const saveAllSettings = (settings: any) => {
  log.info('SaveAllSettings:', JSON.stringify(settings));
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
    storage.set(STORE_KEY, JSON.stringify({}));
    return;
  }
  storage.set(STORE_KEY, JSON.stringify(settings));
};

export const deleteSetting = (name: string) => {
  log.info('deleteSetting:', name);
  let settings: any = storage.getString(STORE_KEY);

  if (!settings) {
    settings = {};
  } else {
    try {
      settings = JSON.parse(settings);
    } catch (e) {
      settings = {};
    }
  }

  delete settings[name];

  storage.set(STORE_KEY, JSON.stringify(settings));
};

export const getSettings = (): any => {
  let settings = storage.getString(STORE_KEY);
  if (!settings) {
    return defaultSettings;
  }
  try {
    const _settings = JSON.parse(settings);
    return _settings;
  } catch {
    return defaultSettings;
  }
};

export const renameSetting = (oldName: string, newName: string): boolean => {
  const from = typeof oldName === 'string' ? oldName.trim() : '';
  const to = typeof newName === 'string' ? newName.trim() : '';
  if (!from || !to || from === to) {
    return false;
  }

  const settings = getSettings();
  if (!(from in settings) || to in settings) {
    return false;
  }

  const next: any = {};
  Object.keys(settings).forEach(key => {
    if (key === from) {
      next[to] = settings[key];
    } else {
      next[key] = settings[key];
    }
  });
  saveAllSettings(next);

  log.info('RenameSetting:', from, '->', to);
  return true;
};

const OPACITY_MIGRATION_KEY = 'user.vgamepad_opacity_migrated';

const migrateLegacyOpacity = () => {
  try {
    if (storage.getBoolean(OPACITY_MIGRATION_KEY)) {
      return;
    }
    storage.set(OPACITY_MIGRATION_KEY, true);

    const fallback = getLocalSettings().virtual_gamepad_opacity;
    if (typeof fallback !== 'number' || !(fallback > 0) || fallback >= 1) {
      return;
    }

    const layouts = getSettings();
    let changed = false;
    Object.keys(layouts).forEach(name => {
      const layout = layouts[name];
      if (!Array.isArray(layout)) {
        return;
      }
      layout.forEach((button: any) => {
        if (button && typeof button === 'object' && !('opacity' in button)) {
          button.opacity = fallback;
          changed = true;
        }
      });
    });

    if (changed) {
      storage.set(STORE_KEY, JSON.stringify(layouts));
      log.info('Migrated legacy gamepad opacity:', fallback);
    }
  } catch (error) {
    log.warn('migrate legacy opacity failed:', error);
  }
};

migrateLegacyOpacity();
