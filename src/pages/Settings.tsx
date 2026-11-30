import React from 'react';
import {
  StyleSheet,
  ScrollView,
  Alert,
  View,
  NativeModules,
  ToastAndroid,
  Platform,
} from 'react-native';
import {Text} from 'react-native-paper';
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
import {clearServerData} from '../store/serverStore';
import {storage} from '../store/mmkv';

import bases from '../common/settings/bases';
import display from '../common/settings/display';
import gamepad from '../common/settings/gamepad';
import vgamepad from '../common/settings/vgamepad';
import audio from '../common/settings/audio';
import xcloud from '../common/settings/xcloud';
import xhome from '../common/settings/xhome';
import sensor from '../common/settings/sensor';
import server from '../common/settings/server';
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
  const authentication = useSelector((state: any) => state.authentication);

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
    clearServerData();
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
              clearServerData();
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
    displaySection.items.push({
      key: 'display_custom',
      title: t('Display'),
      description: t('Set parameters such as screen clarity and saturation'),
      onPress: () => {
        const settings = getSettings();
        if (
          settings.render_engine === 'native' ||
          settings.render_engine === 'nano'
        ) {
          Alert.alert(
            t('Display settings is not working in native render engine.'),
          );
          return;
        }
        navigation.navigate('Display');
      },
    });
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
    list.push(buildSection('sensor', t('SensorSettings'), sensor));

    list.push({
      key: 'dualsense',
      title: t('DualSense'),
      items: [
        {
          key: 'ds5_left',
          title: t('DualSense_adaptive_trigger_left'),
          description: t('DualSense_adaptive_trigger_left_desc'),
          onPress: () =>
            navigation.navigate({
              name: 'Ds5',
              params: {
                type: 'left',
              },
            }),
        },
        {
          key: 'ds5_right',
          title: t('DualSense_adaptive_trigger_right'),
          description: t('DualSense_adaptive_trigger_right_desc'),
          onPress: () =>
            navigation.navigate({
              name: 'Ds5',
              params: {
                type: 'right',
              },
            }),
        },
      ],
    });

    const serverSection = buildSection(
      'server',
      `🌐 ${t('TurnServerSettings')}`,
      server,
    );
    serverSection.items.push({
      key: 'turn_server',
      title: t('TURN server'),
      description: t('Custom TURN server'),
      onPress: () => navigation.navigate('Server'),
    });
    list.push(serverSection);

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

  useGamepadNavigation({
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

  const itemLayouts = React.useRef<Record<number, {y: number; height: number}>>(
    {},
  );
  const scrollViewHeight = React.useRef<number>(0);

  const scrollToFocused = React.useCallback((index: number) => {
    const layout = itemLayouts.current[index];
    if (layout && scrollViewRef.current) {
      const viewH = scrollViewHeight.current || 600;
      const targetY = Math.max(0, layout.y - (viewH - layout.height) / 2);
      scrollViewRef.current.scrollTo({y: targetY, animated: true});
    }
  }, []);

  React.useEffect(() => {
    if (isGamepadActive || Platform.isTV) {
      scrollToFocused(focusedIndex);
    }
  }, [focusedIndex, isGamepadActive, scrollToFocused]);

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
          itemLayouts.current[index] = {y: l.y, height: l.height};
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

  return (
    <View
      style={styles.container}
      onTouchStart={() => {
        if (!Platform.isTV) {
          setIsGamepadActive(false);
        }
      }}>
      <Spinner loading={loading} text={t('Loading...')} />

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
});

export default SettingsScreen;
