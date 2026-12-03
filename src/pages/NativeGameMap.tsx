import React from 'react';
import {
  View,
  StyleSheet,
  FlatList,
  Platform,
  ToastAndroid,
  useWindowDimensions,
} from 'react-native';
import {Button, useTheme} from 'react-native-paper';
import {useTranslation} from 'react-i18next';
import {getSettings, saveSettings} from '../store/settingStore';
import {isStreamSessionActive} from '../store/streamSessionStore';
import {debugFactory} from '../utils/debug';
import MapItem from '../components/MapItem';
import {GAMEPAD_MAPING} from '../common';
import {
  useGamepadNavigation,
  useGamepadActiveState,
} from '../utils/useGamepadNavigation';
import GamepadFooterHints from '../components/GamepadFooterHints';

const log = debugFactory('NativeGameMapScreen');

const defaultMaping = GAMEPAD_MAPING;

const buttonLabels = [
  'A',
  'B',
  'X',
  'Y',
  'DPadUp',
  'DPadDown',
  'DPadLeft',
  'DPadRight',
  'LeftShoulder',
  'RightShoulder',
  'LeftTrigger',
  'RightTrigger',
  'LeftThumb',
  'RightThumb',
  'View',
  'Menu',
  'Nexus',
];

function NativeGameMap({navigation, route}) {
  const {t} = useTranslation();
  const theme = useTheme();
  const {width: windowWidth, height: windowHeight} = useWindowDimensions();
  const isLandscape = windowWidth > windowHeight;
  const columns = isLandscape ? 6 : 2;

  const [maping, setMaping] = React.useState(
    JSON.parse(JSON.stringify(defaultMaping)),
  );

  const [settings, setSettings] = React.useState<any>(null);
  const [focusedIndex, setFocusedIndex] = React.useState<number>(0);
  const [isGamepadActive, setIsGamepadActive] = useGamepadActiveState(false);
  const flatListRef = React.useRef<FlatList>(null);

  const mapingRef = React.useRef(maping);

  React.useEffect(() => {
    log.info('Native Gamemap screen show');
    if (settings === null) {
      const _settings = getSettings();
      log.info('Get localSettings:', JSON.stringify(_settings));
      setSettings(_settings);
      if (_settings.native_gamepad_maping) {
        setMaping(_settings.native_gamepad_maping);
        mapingRef.current = _settings.native_gamepad_maping;
      }
    }
    if (route.params?.button && route.params?.keyCode !== undefined) {
      const button = route.params.button;
      const keyCode = route.params.keyCode;
      console.log('setMaping:', button, keyCode);
      console.log('mapingRef.current:', mapingRef.current);
      setMaping({
        ...mapingRef.current,
        [button]: keyCode,
      });
      mapingRef.current = {
        ...mapingRef.current,
        [button]: keyCode,
      };
    }
  }, [navigation, settings, route.params?.button, route.params?.keyCode]);

  const renderDatas: any = [];
  buttonLabels.forEach(button => {
    renderDatas.push({
      name: button,
      value: maping[button],
    });
  });

  const saveIndex = renderDatas.length;
  const resetIndex = renderDatas.length + 1;
  const backIndex = renderDatas.length + 2;

  React.useEffect(() => {
    if (focusedIndex < renderDatas.length) {
      try {
        flatListRef.current?.scrollToIndex({
          index: focusedIndex,
          viewPosition: 0.5,
          animated: true,
        });
      } catch {}
    }
  }, [focusedIndex, renderDatas.length]);

  const handleItemPress = item => {
    navigation.navigate('GameMapDetail', {
      button: item.name,
    });
  };

  const handleSave = () => {
    console.log('maping:', maping);
    settings.native_gamepad_maping = maping;
    setSettings(settings);
    saveSettings(settings);
    if (isStreamSessionActive()) {
      ToastAndroid.show(t('SavedRestartStreamLater'), ToastAndroid.SHORT);
    }
    navigation.goBack();
  };

  const handleReset = () => {
    setMaping(JSON.parse(JSON.stringify(defaultMaping)));
    mapingRef.current = JSON.parse(JSON.stringify(defaultMaping));
  };

  useGamepadNavigation({
    priority: 10,
    onLeft: () => {
      setIsGamepadActive(true);
      if (focusedIndex === resetIndex) {
        setFocusedIndex(saveIndex);
      } else if (focusedIndex === backIndex && isLandscape) {
        setFocusedIndex(resetIndex);
      } else if (
        focusedIndex < renderDatas.length &&
        focusedIndex % columns !== 0
      ) {
        setFocusedIndex(prev => prev - 1);
      }
    },
    onRight: () => {
      setIsGamepadActive(true);
      if (focusedIndex === saveIndex) {
        setFocusedIndex(resetIndex);
      } else if (focusedIndex === resetIndex && isLandscape) {
        setFocusedIndex(backIndex);
      } else if (
        focusedIndex < renderDatas.length &&
        focusedIndex % columns !== columns - 1 &&
        focusedIndex + 1 < renderDatas.length
      ) {
        setFocusedIndex(prev => prev + 1);
      }
    },
    onUp: () => {
      setIsGamepadActive(true);
      if (focusedIndex === backIndex && !isLandscape) {
        setFocusedIndex(saveIndex);
      } else if (focusedIndex >= renderDatas.length) {
        setFocusedIndex(Math.max(0, renderDatas.length - 1));
      } else if (focusedIndex >= columns) {
        setFocusedIndex(prev => prev - columns);
      }
    },
    onDown: () => {
      setIsGamepadActive(true);
      if (focusedIndex < renderDatas.length) {
        if (focusedIndex + columns < renderDatas.length) {
          setFocusedIndex(prev => prev + columns);
        } else {
          setFocusedIndex(saveIndex);
        }
      } else if (!isLandscape) {
        setFocusedIndex(backIndex);
      }
    },
    onSelect: () => {
      setIsGamepadActive(true);
      if (focusedIndex < renderDatas.length) {
        handleItemPress(renderDatas[focusedIndex]);
      } else if (focusedIndex === saveIndex) {
        handleSave();
      } else if (focusedIndex === resetIndex) {
        handleReset();
      } else if (focusedIndex === backIndex) {
        navigation.goBack();
      }
    },
    onBack: () => {
      navigation.goBack();
    },
  });

  const isFocusable = isGamepadActive || Platform.isTV;

  const saveButton = (
    <Button
      mode="contained"
      buttonColor={
        isFocusable && focusedIndex === saveIndex
          ? theme.colors.primary
          : undefined
      }
      textColor={
        isFocusable && focusedIndex === saveIndex ? '#FFFFFF' : undefined
      }
      style={[
        styles.buttonFlex,
        isFocusable && focusedIndex === saveIndex && styles.tvButtonFocused,
      ]}
      onPress={handleSave}>
      {t('Save Maping')}
    </Button>
  );

  const resetButton = (
    <Button
      mode={
        isFocusable && focusedIndex === resetIndex ? 'contained' : 'outlined'
      }
      buttonColor={
        isFocusable && focusedIndex === resetIndex
          ? theme.colors.primary
          : undefined
      }
      textColor={
        isFocusable && focusedIndex === resetIndex ? '#FFFFFF' : undefined
      }
      style={[
        styles.buttonFlex,
        isFocusable && focusedIndex === resetIndex && styles.tvButtonFocused,
      ]}
      onPress={handleReset}>
      {t('Reset')}
    </Button>
  );

  const backButton = (
    <Button
      mode={isFocusable && focusedIndex === backIndex ? 'contained' : 'text'}
      buttonColor={
        isFocusable && focusedIndex === backIndex
          ? theme.colors.primary
          : undefined
      }
      textColor={
        isFocusable && focusedIndex === backIndex ? '#FFFFFF' : undefined
      }
      style={[
        styles.button,
        isLandscape && styles.buttonInRow,
        isFocusable && focusedIndex === backIndex && styles.tvButtonFocused,
      ]}
      onPress={() => navigation.goBack()}>
      {t('Back')}
    </Button>
  );

  return (
    <View
      style={styles.container}
      onTouchStart={() => {
        if (!Platform.isTV) setIsGamepadActive(false);
      }}>
      <FlatList
        ref={flatListRef}
        key={columns}
        style={[styles.scrollView, isLandscape && styles.scrollViewLandscape]}
        data={renderDatas}
        numColumns={columns}
        onScrollToIndexFailed={() => {}}
        renderItem={({item, index}) => {
          const isFocused = isFocusable && focusedIndex === index;
          return (
            <View
              style={[
                styles.listItem,
                isLandscape && styles.listItemLandscape,
              ]}>
              <MapItem
                mapItem={item}
                isFocused={isFocused}
                compact={isLandscape}
                onPress={handleItemPress}
              />
            </View>
          );
        }}
      />

      <View
        style={[
          styles.buttonWrap,
          isLandscape && styles.buttonWrapLandscape,
          isLandscape && isFocusable && styles.buttonWrapLandscapeHints,
        ]}>
        <View style={styles.buttonRow}>
          {saveButton}
          {resetButton}
          {isLandscape && backButton}
        </View>
        {!isLandscape && backButton}
      </View>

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
  scrollView: {
    marginBottom: 170,
  },
  scrollViewLandscape: {
    marginBottom: 56,
  },
  listItem: {
    width: '50%',
    justifyContent: 'center',
  },
  listItemLandscape: {
    width: '16.6667%',
  },
  buttonWrap: {
    position: 'absolute',
    left: 0,
    width: '100%',
    bottom: 30,
    paddingLeft: 10,
    paddingRight: 10,
  },
  buttonWrapLandscape: {
    bottom: 8,
  },
  buttonWrapLandscapeHints: {
    paddingRight: 130,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 10,
  },
  buttonFlex: {
    flex: 1,
  },
  button: {
    marginTop: 10,
  },
  buttonInRow: {
    marginTop: 0,
    flex: 1,
  },
  tvButtonFocused: {
    borderWidth: 2,
    borderColor: '#FFFFFF',
    elevation: 6,
    shadowColor: '#107C10',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.8,
    shadowRadius: 4,
  },
});

export default NativeGameMap;
