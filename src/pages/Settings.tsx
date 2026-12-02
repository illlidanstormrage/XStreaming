import React from 'react';
import {
  StyleSheet,
  ScrollView,
  Alert,
  View,
  Pressable,
  NativeModules,
  ToastAndroid,
  Platform,
  useWindowDimensions,
} from 'react-native';
import {Text, useTheme} from 'react-native-paper';
import Ionicons from 'react-native-vector-icons/Ionicons';
import Spinner from '../components/Spinner';
import {getSettings, resetSettings} from '../store/settingStore';
import SettingItem from '../components/SettingItem';
import SettingsSectionHeader from '../components/SettingsSectionHeader';
import {useSelector} from 'react-redux';
import RNRestart from 'react-native-restart';
import CookieManager from '@react-native-cookies/cookies';
import {useTranslation} from 'react-i18next';
import {
  useGamepadNavigation,
  useGamepadActiveState,
} from '../utils/useGamepadNavigation';
import GamepadFooterHints from '../components/GamepadFooterHints';
import {debugFactory} from '../utils/debug';
import {clearStreamToken} from '../store/streamTokenStore';
import {clearWebToken} from '../store/webTokenStore';
import {clearXcloudData} from '../store/xcloudStore';
import {clearConsolesData} from '../store/consolesStore';
import {storage} from '../store/mmkv';

import bases from '../common/settings/bases';
import display from '../common/settings/display';
import gamepad from '../common/settings/gamepad';
import vgamepad from '../common/settings/vgamepad';
import audio from '../common/settings/audio';
import xcloud from '../common/settings/xcloud';
import xhome from '../common/settings/xhome';
import others from '../common/settings/others';

import pkg from '../../package.json';

const {UsbRumbleManager} = NativeModules;

const log = debugFactory('SettingsScreen');

const COLLAPSED_SECTIONS_KEY = 'ui.settings.collapsed_sections';

type SettingsSectionItem = {
  key: string;
  title: string;
  description?: string;
  onPress: () => void;
};

type SettingsSection = {
  key: string;
  title: string;
  items: SettingsSectionItem[];
};

const readCollapsedSections = (): string[] => {
  try {
    const raw = storage.getString(COLLAPSED_SECTIONS_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(item => typeof item === 'string');
  } catch (e) {
    return [];
  }
};

const writeCollapsedSections = (sections: string[]) => {
  try {
    storage.set(COLLAPSED_SECTIONS_KEY, JSON.stringify(sections));
  } catch (e) {}
};

function SettingsScreen({navigation}) {
  const {t, i18n} = useTranslation();
  const theme = useTheme();
  const authentication = useSelector((state: any) => state.authentication);

  const {width: windowWidth, height: windowHeight} = useWindowDimensions();
  const isLandscape = windowWidth > windowHeight;

  const [isGamepadActive, setIsGamepadActive] = useGamepadActiveState();
  const [focusedIndex, setFocusedIndex] = React.useState(0);
  const scrollViewRef = React.useRef<ScrollView>(null);

  const currentLanguage = i18n.language;

  const [loading, setLoading] = React.useState(false);
  const [collapsedSections, setCollapsedSections] = React.useState<string[]>(
    readCollapsedSections,
  );

  const collapsedSectionSet = React.useMemo(
    () => new Set(collapsedSections),
    [collapsedSections],
  );

  const toggleSection = React.useCallback((key: string) => {
    setCollapsedSections(prev => {
      const next = prev.includes(key)
        ? prev.filter(item => item !== key)
        : [...prev, key];
      writeCollapsedSections(next);
      return next;
    });
  }, []);

  const sisuToken = authentication._tokenStore.getSisuToken();
  const userToken = authentication._tokenStore.getUserToken();

  let isAuthed = false;
  let user = '';

  if (sisuToken && sisuToken.data && sisuToken.data.AuthorizationToken) {
    isAuthed = true;

    if (sisuToken.data.AuthorizationToken.DisplayClaims) {
      try {
        user = sisuToken.data.AuthorizationToken.DisplayClaims.xui[0].mgt;
      } catch (e) {}
    }
  }

  if (userToken && userToken.data && userToken.data.access_token) {
    isAuthed = true;
  }

  const handleClearCache = React.useCallback(() => {
    clearXcloudData();
    clearConsolesData();
    resetSettings();
    ToastAndroid.show(t('Success'), ToastAndroid.SHORT);
    setTimeout(() => {
      RNRestart.restart();
    }, 1000);
  }, [t]);

  const handleItemPress = React.useCallback(
    async (id: any) => {
      if (id === 'logout') {
        Alert.alert(t('Warning'), t('Do you want to logout?'), [
          {
            text: t('Cancel'),
            style: 'cancel',
          },
          {
            text: t('Confirm'),
            style: 'default',
            onPress: () => {
              setLoading(true);
              clearStreamToken();
              clearWebToken();
              clearXcloudData();
              clearConsolesData();
              authentication._tokenStore.clear();
              CookieManager.clearAll();
              try {
                storage.delete('user.account_tier');
                storage.delete('user.account_tier_owner');
                storage.delete('user.gamertag');
                storage.delete('user.gamerpic');
              } catch {}
              setTimeout(() => {
                RNRestart.restart();
              }, 1000);
            },
          },
        ]);
      } else if (id === 'maping') {
        const settings = getSettings();
        const hasValidUsbDevice = await UsbRumbleManager.getHasValidUsbDevice();
        const isUsbMode = settings.bind_usb_device && hasValidUsbDevice;
        if (isUsbMode) {
          Alert.alert(
            t(
              'After replacing the Android controller driver, controller button mapping is temporarily not supported',
            ),
          );
          return;
        }
        if (settings.gamepad_kernal === 'Web') {
          navigation.navigate('GameMap');
        } else {
          navigation.navigate('NativeGameMap');
        }
      } else if (id === 'debug') {
        navigation.navigate('Debug');
      } else {
        navigation.navigate('SettingDetail', {
          id,
        });
      }
    },
    [authentication, navigation, t],
  );

  const buildSection = React.useCallback(
    (key: string, title: string, metas: any[]): SettingsSection => ({
      key,
      title,
      items: metas.map(meta => ({
        key: meta.name,
        title: meta.title,
        description: meta.description,
        onPress: () => handleItemPress(meta.name),
      })),
    }),
    [handleItemPress],
  );

  const sections: SettingsSection[] = React.useMemo(() => {
    const list: SettingsSection[] = [];

    list.push(buildSection('bases', `⚙️ ${t('BasesSettings')}`, bases));
    list.push(buildSection('xcloud', `☁️ ${t('XcloudSettings')}`, xcloud));

    const displaySection = buildSection(
      'display',
      `🖥️ ${t('DisplaySettings')}`,
      display.filter(
        meta => !Platform.isTV || meta.name !== 'picture_in_picture',
      ),
    );
    list.push(displaySection);

    const gamepadSection = buildSection(
      'gamepad',
      `🎮 ${t('GamepadSettings')}`,
      gamepad,
    );
    gamepadSection.items.push({
      key: 'gamepad_test',
      title: t('GamepadTestTitle'),
      description: t('GamepadTestDescription'),
      onPress: () => navigation.navigate('GamepadTest'),
    });
    list.push(gamepadSection);

    const vgamepadSection = buildSection(
      'vgamepad',
      `🧩 ${t('vGamepadSettings')}`,
      vgamepad,
    );
    vgamepadSection.items.push(
      {
        key: 'vgamepad_custom',
        title: t('Customize virtual buttons'),
        description: t('Customize buttons of virtual gamepad'),
        onPress: () => navigation.navigate('VirtualGamepadSettings'),
      },
      {
        key: 'vgamepad_hold',
        title: t('Auto toggle hold buttons'),
        description: t('Select what buttons become toggle holdable'),
        onPress: () => navigation.navigate('HoldButtons'),
      },
      {
        key: 'vgamepad_macro',
        title: t('Virtual macro settings'),
        description: t('Enable macro button and edit its action sequence'),
        onPress: () => navigation.navigate('VirtualMacroSettings'),
      },
    );
    list.push(vgamepadSection);

    list.push(buildSection('audio', `🔊 ${t('AudioSettings')}`, audio));
    list.push(buildSection('xhome', t('XchomeSettings'), xhome));

    const othersSection = buildSection('others', t('Others'), others);
    othersSection.items.push({
      key: 'clear_cache',
      title: t('Clear Cache'),
      description: t('Clear XStreaming Cache Data(Keep login data)'),
      onPress: handleClearCache,
    });
    othersSection.items.push({
      key: 'transfer',
      title: t('ConfigTransfer'),
      description: t('ConfigTransferDescription'),
      onPress: () => navigation.navigate('Transfer'),
    });
    othersSection.items.push({
      key: 'device_infos',
      title: t('Device testing'),
      description: t('Testing current device and controller'),
      onPress: () => navigation.navigate('DeviceInfos'),
    });
    othersSection.items.push({
      key: 'about',
      title: t('About'),
      description: t('About XStreaming'),
      onPress: () => {
        if (currentLanguage === 'zh' || currentLanguage === 'zht') {
          navigation.navigate('AboutZh');
        } else {
          navigation.navigate('About');
        }
      },
    });
    if (currentLanguage === 'zh' || currentLanguage === 'zht') {
      othersSection.items.push({
        key: 'feedback',
        title: '支持及交流',
        description: '支持开发或交流使用心得',
        onPress: () => navigation.navigate('Feedback'),
      });
    }
    if (__DEV__) {
      othersSection.items.push({
        key: 'debug',
        title: 'DEBUG',
        description: 'Enter debug',
        onPress: () => handleItemPress('debug'),
      });
    }
    othersSection.items.push(
      {
        key: 'history',
        title: t('HistoryTitle'),
        description: t('HistoryDesc'),
        onPress: () => navigation.navigate('History'),
      },
      {
        key: 'thanks',
        title: t('Thanks'),
        onPress: () => navigation.navigate('Thanks'),
      },
    );
    if (isAuthed) {
      othersSection.items.push({
        key: 'logout',
        title: t('Logout'),
        description: user ? `${t('Current user')}: ${user}` : undefined,
        onPress: () => handleItemPress('logout'),
      });
    }
    list.push(othersSection);

    return list;
  }, [
    buildSection,
    currentLanguage,
    handleClearCache,
    handleItemPress,
    isAuthed,
    navigation,
    t,
    user,
  ]);

  const settingActions = React.useMemo(
    () =>
      sections.flatMap(section =>
        collapsedSectionSet.has(section.key)
          ? []
          : section.items.map(item => item.onPress),
      ),
    [sections, collapsedSectionSet],
  );

  React.useEffect(() => {
    setFocusedIndex(prev =>
      Math.min(prev, Math.max(0, settingActions.length - 1)),
    );
  }, [settingActions.length]);

  const [menuIndex, setMenuIndex] = React.useState(0);
  const [itemIndex, setItemIndex] = React.useState(0);
  const [focusedPane, setFocusedPane] = React.useState<'menu' | 'items'>(
    'menu',
  );
  const [activeSectionKey, setActiveSectionKey] = React.useState<string>(
    () => sections[0]?.key || 'bases',
  );

  const activeSection = React.useMemo(() => {
    return (
      sections.find(section => section.key === activeSectionKey) || sections[0]
    );
  }, [sections, activeSectionKey]);

  const activeItems = React.useMemo(
    () => activeSection?.items || [],
    [activeSection],
  );

  React.useEffect(() => {
    const idx = sections.findIndex(section => section.key === activeSectionKey);
    if (idx < 0) {
      setActiveSectionKey(sections[0]?.key || 'bases');
      setMenuIndex(0);
      setItemIndex(0);
    } else if (idx !== menuIndex) {
      setMenuIndex(idx);
    }
  }, [sections, activeSectionKey, menuIndex]);

  React.useEffect(() => {
    setItemIndex(prev => Math.min(prev, Math.max(0, activeItems.length - 1)));
  }, [activeItems.length]);

  const menuScrollRef = React.useRef<ScrollView>(null);
  const itemsScrollRef = React.useRef<ScrollView>(null);
  const menuLayouts = React.useRef<Record<number, {y: number; height: number}>>(
    {},
  );
  const itemLayouts = React.useRef<Record<number, {y: number; height: number}>>(
    {},
  );
  const menuViewHeight = React.useRef<number>(0);
  const itemsViewHeight = React.useRef<number>(0);

  const scrollPaneTo = React.useCallback(
    (pane: 'menu' | 'items', index: number) => {
      const layouts =
        pane === 'menu' ? menuLayouts.current : itemLayouts.current;
      const layout = layouts[index];
      if (!layout) {
        return;
      }
      const ref =
        pane === 'menu' ? menuScrollRef.current : itemsScrollRef.current;
      const viewHeight =
        (pane === 'menu' ? menuViewHeight.current : itemsViewHeight.current) ||
        320;
      const targetY = Math.max(
        0,
        layout.y - Math.max(0, (viewHeight - layout.height) / 2),
      );
      ref?.scrollTo({y: targetY, animated: true});
    },
    [],
  );

  React.useEffect(() => {
    itemLayouts.current = {};
  }, [activeSectionKey]);

  React.useEffect(() => {
    if (!isLandscape) {
      return;
    }
    if (!(isGamepadActive || Platform.isTV)) {
      return;
    }
    if (focusedPane === 'menu') {
      scrollPaneTo('menu', menuIndex);
    } else {
      scrollPaneTo('items', itemIndex);
    }
  }, [
    isLandscape,
    isGamepadActive,
    focusedPane,
    menuIndex,
    itemIndex,
    scrollPaneTo,
  ]);

  useGamepadNavigation({
    enabled: !isLandscape,
    onUp: () => {
      setFocusedIndex(prev => Math.max(0, prev - 1));
    },
    onDown: () => {
      setFocusedIndex(prev => Math.min(settingActions.length - 1, prev + 1));
    },
    onSelect: () => {
      if (settingActions[focusedIndex]) {
        settingActions[focusedIndex]();
      }
    },
    onBack: () => {
      navigation.goBack();
    },
  });

  useGamepadNavigation({
    enabled: isLandscape,
    onUp: () => {
      if (focusedPane === 'menu') {
        const next = Math.max(0, menuIndex - 1);
        setMenuIndex(next);
        if (sections[next]) {
          setActiveSectionKey(sections[next].key);
          setItemIndex(0);
        }
      } else {
        setItemIndex(prev => Math.max(0, prev - 1));
      }
    },
    onDown: () => {
      if (focusedPane === 'menu') {
        const next = Math.min(sections.length - 1, menuIndex + 1);
        setMenuIndex(next);
        if (sections[next]) {
          setActiveSectionKey(sections[next].key);
          setItemIndex(0);
        }
      } else {
        setItemIndex(prev => Math.min(activeItems.length - 1, prev + 1));
      }
    },
    onLeft: () => {
      if (focusedPane === 'items') {
        setFocusedPane('menu');
      }
    },
    onRight: () => {
      if (focusedPane === 'menu' && activeItems.length > 0) {
        setItemIndex(0);
        setFocusedPane('items');
      }
    },
    onSelect: () => {
      if (focusedPane === 'menu') {
        if (sections[menuIndex]) {
          setActiveSectionKey(sections[menuIndex].key);
        }
        setItemIndex(0);
        setFocusedPane('items');
        return;
      }
      const item = activeItems[itemIndex];
      if (item) {
        item.onPress();
      }
    },
    onBack: () => {
      navigation.goBack();
    },
  });

  const itemLayoutsPortrait = React.useRef<
    Record<number, {y: number; height: number}>
  >({});
  const scrollViewHeight = React.useRef<number>(0);

  const scrollToFocused = React.useCallback((index: number) => {
    const layout = itemLayoutsPortrait.current[index];
    if (layout && scrollViewRef.current) {
      const viewH = scrollViewHeight.current || 600;
      const targetY = Math.max(0, layout.y - (viewH - layout.height) / 2);
      scrollViewRef.current.scrollTo({y: targetY, animated: true});
    }
  }, []);

  React.useEffect(() => {
    if (!isLandscape && (isGamepadActive || Platform.isTV)) {
      scrollToFocused(focusedIndex);
    }
  }, [focusedIndex, isGamepadActive, scrollToFocused, isLandscape]);

  React.useEffect(() => {
    log.info('settings page show');
  }, [navigation]);

  let itemIndexCounter = 0;
  const renderItem = (item: SettingsSectionItem) => {
    const index = itemIndexCounter++;
    const isFocused =
      (isGamepadActive || Platform.isTV) && focusedIndex === index;
    return (
      <View
        key={item.key}
        onLayout={e => {
          const l = e.nativeEvent.layout;
          itemLayoutsPortrait.current[index] = {y: l.y, height: l.height};
          if (focusedIndex === index && (isGamepadActive || Platform.isTV)) {
            scrollToFocused(index);
          }
        }}>
        <SettingItem
          title={item.title}
          description={item.description}
          isFocused={isFocused}
          onPress={item.onPress}
        />
      </View>
    );
  };

  const renderPortraitContent = () => (
    <ScrollView
      ref={scrollViewRef}
      removeClippedSubviews={false}
      onLayout={e => {
        scrollViewHeight.current = e.nativeEvent.layout.height;
      }}
      contentContainerStyle={{
        paddingBottom: isGamepadActive || Platform.isTV ? 160 : 20,
      }}>
      {sections.map(section => {
        const collapsed = collapsedSectionSet.has(section.key);
        return (
          <React.Fragment key={section.key}>
            <SettingsSectionHeader
              sectionKey={section.key}
              title={section.title}
              collapsed={collapsed}
              onToggle={toggleSection}
            />

            {!collapsed && section.items.map(item => renderItem(item))}
          </React.Fragment>
        );
      })}

      <View style={styles.version}>
        <Text style={styles.versionText} variant="titleMedium">
          {t('Version')}: v{pkg.version}
        </Text>
        <Text style={styles.versionText} variant="titleSmall">
          © 2024-{new Date().getFullYear()} Geocld
        </Text>
      </View>
    </ScrollView>
  );

  const menuPaneWidth = Math.min(
    230,
    Math.max(140, Math.round(windowWidth * 0.3)),
  );

  const renderLandscapeContent = () => {
    const interactionsEnabled = isGamepadActive || Platform.isTV;
    return (
      <View style={styles.splitRoot}>
        <ScrollView
          ref={menuScrollRef}
          style={[styles.menuPane, {width: menuPaneWidth}]}
          contentContainerStyle={styles.menuPaneContent}
          onLayout={e => {
            menuViewHeight.current = e.nativeEvent.layout.height;
          }}>
          {sections.map((section, index) => {
            const isActive = section.key === activeSection?.key;
            const isFocused =
              interactionsEnabled &&
              focusedPane === 'menu' &&
              menuIndex === index;
            return (
              <Pressable
                key={section.key}
                onLayout={e => {
                  const l = e.nativeEvent.layout;
                  menuLayouts.current[index] = {y: l.y, height: l.height};
                }}
                onPress={() => {
                  setMenuIndex(index);
                  setActiveSectionKey(section.key);
                  setItemIndex(0);
                  setFocusedPane('items');
                }}
                style={({pressed}) => [
                  styles.menuRow,
                  isActive && [
                    styles.menuRowActive,
                    {
                      backgroundColor: theme.dark
                        ? 'rgba(255, 255, 255, 0.1)'
                        : 'rgba(0, 0, 0, 0.05)',
                      borderColor: theme.colors.primary,
                    },
                  ],
                  isFocused && {
                    borderColor: theme.colors.primary,
                    backgroundColor: theme.dark
                      ? 'rgba(255, 255, 255, 0.18)'
                      : 'rgba(0, 0, 0, 0.08)',
                  },
                  pressed && styles.menuRowPressed,
                ]}>
                <Text
                  numberOfLines={2}
                  style={[
                    styles.menuRowText,
                    isActive && {
                      color: theme.colors.primary,
                      fontWeight: '700',
                    },
                  ]}>
                  {section.title}
                </Text>
                <Ionicons
                  name="chevron-forward-outline"
                  size={14}
                  color={
                    isActive
                      ? theme.colors.primary
                      : theme.dark
                      ? 'rgba(255, 255, 255, 0.35)'
                      : 'rgba(0, 0, 0, 0.3)'
                  }
                />
              </Pressable>
            );
          })}

          <View style={styles.versionSplit}>
            <Text style={styles.versionTextSmall} variant="labelSmall">
              v{pkg.version}
            </Text>
          </View>
        </ScrollView>

        <View
          style={[
            styles.splitDivider,
            {
              backgroundColor: theme.dark
                ? 'rgba(255, 255, 255, 0.1)'
                : 'rgba(0, 0, 0, 0.08)',
            },
          ]}
        />

        <ScrollView
          ref={itemsScrollRef}
          style={styles.itemsPane}
          contentContainerStyle={[
            styles.itemsPaneContent,
            {paddingBottom: interactionsEnabled ? 64 : 16},
          ]}
          onLayout={e => {
            itemsViewHeight.current = e.nativeEvent.layout.height;
          }}>
          <Text
            numberOfLines={1}
            style={[styles.itemsPaneTitle, {color: theme.colors.primary}]}>
            {activeSection?.title || ''}
          </Text>

          {activeItems.map((item, index) => {
            const isFocused =
              interactionsEnabled &&
              focusedPane === 'items' &&
              itemIndex === index;
            return (
              <View
                key={item.key}
                onLayout={e => {
                  const l = e.nativeEvent.layout;
                  itemLayouts.current[index] = {y: l.y, height: l.height};
                }}>
                <SettingItem
                  compact
                  title={item.title}
                  description={item.description}
                  isFocused={isFocused}
                  onPress={item.onPress}
                />
              </View>
            );
          })}
        </ScrollView>
      </View>
    );
  };

  return (
    <View
      style={styles.container}
      onTouchStart={() => {
        if (!Platform.isTV) {
          setIsGamepadActive(false);
        }
      }}>
      <Spinner loading={loading} text={t('Loading...')} />

      {isLandscape ? renderLandscapeContent() : renderPortraitContent()}

      <GamepadFooterHints
        visible={isGamepadActive || Platform.isTV}
        hints={[
          {button: 'A', label: t('Select')},
          {button: 'B', label: t('Back')},
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  backdrop: {
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  version: {
    paddingTop: 20,
    paddingBottom: 50,
    textAlign: 'center',
  },
  versionText: {
    textAlign: 'center',
    paddingTop: 10,
  },
  splitRoot: {
    flex: 1,
    flexDirection: 'row',
  },
  menuPane: {
    flexGrow: 0,
  },
  menuPaneContent: {
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
    paddingHorizontal: 10,
    marginVertical: 2,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  menuRowActive: {
    borderWidth: 2,
  },
  menuRowPressed: {
    opacity: 0.7,
  },
  menuRowText: {
    flex: 1,
    fontSize: 13,
    marginRight: 6,
  },
  versionSplit: {
    paddingVertical: 10,
    alignItems: 'center',
  },
  versionTextSmall: {
    opacity: 0.6,
  },
  splitDivider: {
    width: StyleSheet.hairlineWidth,
    marginVertical: 8,
  },
  itemsPane: {
    flex: 1,
  },
  itemsPaneContent: {
    paddingTop: 6,
    paddingBottom: 16,
  },
  itemsPaneTitle: {
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: 12,
    paddingBottom: 6,
  },
});

export default SettingsScreen;
