import React from 'react';
import {
  BackHandler,
  DeviceEventEmitter,
  NativeModules,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import {Button, Text, useTheme} from 'react-native-paper';
import {useTranslation} from 'react-i18next';
import GamepadTestView from '../components/GamepadTestView';
import {
  resumeGamepadNavigation,
  suspendGamepadNavigation,
} from '../utils/useGamepadNavigation';

const {GamepadManager} = NativeModules;

const TEST_SCREEN = 'gamepadtest';

const BUTTONS: Array<[string, number]> = [
  ['A', 1],
  ['B', 2],
  ['X', 4],
  ['Y', 8],
  ['Left', 16],
  ['Right', 32],
  ['Up', 64],
  ['Down', 128],
  ['LB', 256],
  ['RB', 512],
  ['LS', 1024],
  ['RS', 2048],
  ['Menu', 4096],
  ['View', 8192],
  ['Nexus', 32768],
];

const USB_BUTTON_MASK: Array<[number, number]> = [
  [4096, 1],
  [8192, 2],
  [16384, 4],
  [32768, 8],
  [4, 16],
  [8, 32],
  [1, 64],
  [2, 128],
  [256, 256],
  [512, 512],
  [64, 1024],
  [128, 2048],
  [16, 4096],
  [32, 8192],
  [1024, 32768],
];

function usbButtonsToTestMask(keyCode: number) {
  let mask = 0;
  for (const [from, to] of USB_BUTTON_MASK) {
    if ((keyCode & from) !== 0) {
      mask |= to;
    }
  }
  return mask;
}

const initialState = {
  active: false,
  status: 'idle',
  name: '',
  buttons: 0,
  leftX: 0,
  leftY: 0,
  rightX: 0,
  rightY: 0,
  l2: 0,
  r2: 0,
};

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

function chunk<T>(list: T[], size: number) {
  const rows: T[][] = [];
  for (let i = 0; i < list.length; i += size) {
    rows.push(list.slice(i, i + size));
  }
  return rows;
}

function normalizeNativeEvent(nativeEvent: any) {
  return {
    active: true,
    status: nativeEvent?.status || 'android',
    name: '',
    buttons: Number(nativeEvent?.buttons) || 0,
    leftX: clamp(Number(nativeEvent?.leftX) || 0, -1, 1),
    leftY: clamp(Number(nativeEvent?.leftY) || 0, -1, 1),
    rightX: clamp(Number(nativeEvent?.rightX) || 0, -1, 1),
    rightY: clamp(Number(nativeEvent?.rightY) || 0, -1, 1),
    l2: clamp(Number(nativeEvent?.l2) || 0, 0, 1),
    r2: clamp(Number(nativeEvent?.r2) || 0, 0, 1),
  };
}

function AxisRow({
  label,
  value,
  compact,
}: {
  label: string;
  value: number;
  compact?: boolean;
}) {
  const theme = useTheme();
  const percent = ((clamp(value, -1, 1) + 1) / 2) * 100;
  return (
    <View style={compact ? styles.axisRowCompact : styles.axisRow}>
      <Text style={compact ? styles.axisLabelCompact : styles.axisLabel}>
        {label}
      </Text>
      <View
        style={[
          compact ? styles.axisTrackCompact : styles.axisTrack,
          {backgroundColor: theme.colors.surfaceVariant},
        ]}>
        <View
          style={[styles.axisCenter, {backgroundColor: theme.colors.outline}]}
        />
        <View
          style={[
            styles.axisNeedle,
            {left: `${percent}%`, backgroundColor: theme.colors.primary},
          ]}
        />
      </View>
      <Text style={compact ? styles.axisValueCompact : styles.axisValue}>
        {value.toFixed(2)}
      </Text>
    </View>
  );
}

function TriggerRow({
  label,
  value,
  compact,
}: {
  label: string;
  value: number;
  compact?: boolean;
}) {
  const theme = useTheme();
  return (
    <View style={compact ? styles.axisRowCompact : styles.axisRow}>
      <Text style={compact ? styles.axisLabelCompact : styles.axisLabel}>
        {label}
      </Text>
      <View
        style={[
          compact ? styles.axisTrackCompact : styles.axisTrack,
          {backgroundColor: theme.colors.surfaceVariant},
        ]}>
        <View
          style={[
            styles.triggerFill,
            {
              width: `${clamp(value, 0, 1) * 100}%`,
              backgroundColor: theme.colors.primary,
            },
          ]}
        />
      </View>
      <Text style={compact ? styles.axisValueCompact : styles.axisValue}>
        {value.toFixed(2)}
      </Text>
    </View>
  );
}

function GamepadTestScreen({navigation}: any) {
  const {t} = useTranslation();
  const theme = useTheme();
  const {width, height} = useWindowDimensions();
  const isLandscape = width > height;
  const [state, setState] = React.useState(initialState);

  React.useEffect(() => {
    GamepadManager?.setCurrentScreen?.(TEST_SCREEN);
    suspendGamepadNavigation();
    return () => {
      GamepadManager?.setCurrentScreen?.('');
      resumeGamepadNavigation();
    };
  }, []);

  React.useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        navigation?.goBack();
        return true;
      },
    );
    return () => subscription.remove();
  }, [navigation]);

  React.useEffect(() => {
    let pending: any = null;
    let timer: any = null;

    const flush = () => {
      timer = null;
      if (pending) {
        setState(pending);
        pending = null;
      }
    };

    const subscription = DeviceEventEmitter.addListener(
      'onGamepadReport',
      params => {
        pending = {
          active: true,
          status: 'usb',
          name: '',
          buttons: usbButtonsToTestMask(Number(params?.keyCode) || 0),
          leftX: clamp(Number(params?.leftStickX) || 0, -1, 1),
          leftY: clamp(Number(params?.leftStickY) || 0, -1, 1),
          rightX: clamp(Number(params?.rightStickX) || 0, -1, 1),
          rightY: clamp(Number(params?.rightStickY) || 0, -1, 1),
          l2: clamp(Number(params?.leftTrigger) || 0, 0, 1),
          r2: clamp(Number(params?.rightTrigger) || 0, 0, 1),
        };

        if (!timer) {
          timer = setTimeout(flush, 33);
        }
      },
    );

    return () => {
      subscription.remove();
      if (timer) {
        clearTimeout(timer);
      }
    };
  }, []);

  const handleState = React.useCallback((event: any) => {
    setState(normalizeNativeEvent(event.nativeEvent));
  }, []);

  const rumble = React.useCallback(() => {
    GamepadManager.vibrate(60000, 100, 100, 100, 1000, 5);
    setTimeout(() => {
      GamepadManager.vibrate(0, 0, 0, 0, 0, 3);
    }, 1000);
  }, []);

  const pressed = (mask: number) => Math.floor(state.buttons / mask) % 2 === 1;

  const renderPill = ([label, mask]: [string, number]) => (
    <View
      key={label}
      style={[
        styles.buttonPill,
        isLandscape && styles.buttonPillWide,
        {
          backgroundColor: pressed(mask)
            ? theme.colors.primary
            : theme.colors.surfaceVariant,
        },
      ]}>
      <Text
        numberOfLines={1}
        style={{
          color: pressed(mask)
            ? theme.colors.onPrimary
            : theme.colors.onSurface,
        }}>
        {label}
      </Text>
    </View>
  );

  const buttonsSection = (
    <View style={[styles.section, isLandscape && styles.sectionCompact]}>
      <Text variant="titleSmall" style={styles.sectionTitle}>
        {t('GamepadTestButtons')}
      </Text>
      {isLandscape ? (
        chunk(BUTTONS, 5).map((row, index) => (
          <View key={index} style={styles.buttonRow}>
            {row.map(renderPill)}
          </View>
        ))
      ) : (
        <View style={styles.buttonGrid}>{BUTTONS.map(renderPill)}</View>
      )}
    </View>
  );

  const sticksSection = (
    <View style={[styles.section, isLandscape && styles.sectionCompact]}>
      <Text variant="titleSmall" style={styles.sectionTitle}>
        {t('GamepadTestSticks')}
      </Text>
      <AxisRow label="LX" value={state.leftX} compact={isLandscape} />
      <AxisRow label="LY" value={state.leftY} compact={isLandscape} />
      <AxisRow label="RX" value={state.rightX} compact={isLandscape} />
      <AxisRow label="RY" value={state.rightY} compact={isLandscape} />
    </View>
  );

  const triggersSection = (
    <View style={[styles.section, isLandscape && styles.sectionCompact]}>
      <Text variant="titleSmall" style={styles.sectionTitle}>
        {t('GamepadTestTriggers')}
      </Text>
      <TriggerRow label="LT" value={state.l2} compact={isLandscape} />
      <TriggerRow label="RT" value={state.r2} compact={isLandscape} />
    </View>
  );

  return (
    <View style={styles.container}>
      <GamepadTestView
        style={styles.nativeInput}
        swapDpad={false}
        onState={handleState}
      />

      <ScrollView
        contentContainerStyle={[
          styles.content,
          isLandscape && styles.contentLandscape,
        ]}>
        <View
          style={[styles.headerRow, isLandscape && styles.headerRowLandscape]}>
          <Text variant="titleMedium">{t('GamepadTestTitle')}</Text>
          <View style={styles.headerActions}>
            <Button mode="contained" compact={isLandscape} onPress={rumble}>
              {t('GamepadTestRumble')}
            </Button>
            <Button
              mode="outlined"
              compact={isLandscape}
              onPress={() => navigation?.goBack()}>
              {t('Back')}
            </Button>
          </View>
        </View>

        {isLandscape ? (
          <View style={styles.columns}>
            <View style={styles.columnButtons}>{buttonsSection}</View>
            <View style={styles.columnBars}>
              {sticksSection}
              {triggersSection}
            </View>
          </View>
        ) : (
          <>
            {buttonsSection}
            {sticksSection}
            {triggersSection}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  nativeInput: {
    width: 1,
    height: 1,
    opacity: 0,
  },
  content: {
    padding: 16,
    gap: 16,
  },
  contentLandscape: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerRowLandscape: {
    gap: 8,
  },
  headerActions: {
    flexDirection: 'row',
    gap: 8,
  },
  columns: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 18,
  },
  columnButtons: {
    flex: 1.6,
  },
  columnBars: {
    flex: 1,
    gap: 14,
  },
  section: {
    gap: 10,
  },
  sectionCompact: {
    gap: 8,
  },
  sectionTitle: {
    marginBottom: 2,
  },
  buttonGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  buttonRow: {
    flexDirection: 'row',
    alignSelf: 'stretch',
    gap: 6,
  },
  buttonPill: {
    minWidth: 76,
    height: 36,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  buttonPillWide: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    minWidth: 0,
    height: 32,
    paddingHorizontal: 4,
  },
  axisRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  axisRowCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  axisLabel: {
    width: 34,
  },
  axisLabelCompact: {
    width: 26,
    fontSize: 12,
  },
  axisValue: {
    width: 48,
    textAlign: 'right',
  },
  axisValueCompact: {
    width: 38,
    fontSize: 12,
    textAlign: 'right',
  },
  axisTrack: {
    flex: 1,
    height: 18,
    borderRadius: 4,
    overflow: 'hidden',
  },
  axisTrackCompact: {
    flex: 1,
    height: 14,
    borderRadius: 3,
    overflow: 'hidden',
  },
  axisCenter: {
    position: 'absolute',
    left: '50%',
    width: 1,
    height: '100%',
  },
  axisNeedle: {
    position: 'absolute',
    width: 4,
    height: '100%',
    marginLeft: -2,
  },
  triggerFill: {
    height: '100%',
  },
});

export default GamepadTestScreen;
