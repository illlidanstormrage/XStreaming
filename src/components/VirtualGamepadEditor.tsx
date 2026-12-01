import React from 'react';
import {View, StyleSheet, Dimensions} from 'react-native';
import {useTranslation} from 'react-i18next';
import {
  Portal,
  Modal,
  Card,
  RadioButton,
  Text,
  Divider,
  Button,
  IconButton,
  useTheme,
} from 'react-native-paper';
import Draggable from 'react-native-draggable';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Slider from '@react-native-community/slider';
import GridBackground from './GridBackground';
import GamepadButton from './CustomGamepad/Button';
import {getSettings as getGamepadLayouts} from '../store/gamepadStore';
import {
  createDefaultMacroLayoutButton,
  ensureMacroLayoutButton,
} from '../utils/virtualMacro';
import {
  createDefaultVirtualDPadButton,
  ensureVirtualDPadLayoutButton,
} from '../utils/virtualDPad';

export type ButtonConfig = {
  name: string;
  x: number;
  y: number;
  scale?: number;
  opacity?: number;
  show?: boolean;
  width?: number;
  height?: number;
};

const STICK_PREVIEW_SIZE = 120;

const isStickButton = (name: string) =>
  name === 'LeftStick' || name === 'RightStick';

export interface VirtualGamepadEditorProps {
  visible: boolean;
  profileName: string;
  onSave: (buttons: ButtonConfig[]) => void;
  onCancel: () => void;
}

const buildDefaultButtons = (): ButtonConfig[] => {
  const {width, height} = Dimensions.get('window');
  const nexusLeft = width * 0.5 - 20;
  const viewLeft = width * 0.5 - 100;
  const menuLeft = width * 0.5 + 60;
  const dpadSize = 160;

  return [
    {name: 'LeftTrigger', x: 30, y: 40, scale: 1, show: true},
    {name: 'RightTrigger', x: width - 40, y: 40, scale: 1, show: true},
    {name: 'LeftShoulder', x: 30, y: 100, scale: 1, show: true},
    {name: 'RightShoulder', x: width - 40, y: 100, scale: 1, show: true},
    {name: 'A', x: width - 90, y: height - 60, scale: 1, show: true},
    {name: 'B', x: width - 40, y: height - 110, scale: 1, show: true},
    {name: 'X', x: width - 140, y: height - 110, scale: 1, show: true},
    {name: 'Y', x: width - 90, y: height - 160, scale: 1, show: true},
    {name: 'LeftThumb', x: 225, y: height - 80, scale: 1, show: true},
    {name: 'RightThumb', x: width - 235, y: height - 70, scale: 1, show: true},
    {name: 'View', x: viewLeft, y: height - 30, scale: 1, show: true},
    {name: 'Nexus', x: nexusLeft, y: height - 30, scale: 1, show: true},
    {name: 'Menu', x: menuLeft, y: height - 30, scale: 1, show: true},
    createDefaultVirtualDPadButton(15, height - dpadSize - 15, dpadSize, dpadSize),
    {name: 'LeftStick', x: 175, y: height - 205, show: true},
    {name: 'RightStick', x: width - 265, y: height - 195, show: true},
    createDefaultMacroLayoutButton(width, height),
  ];
};

const VirtualGamepadEditor: React.FC<VirtualGamepadEditorProps> = ({
  visible,
  profileName,
  onSave,
  onCancel,
}) => {
  const {t} = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [buttons, setButtons] = React.useState<ButtonConfig[]>([]);
  const [defaultButtons, setDefaultButtons] = React.useState<ButtonConfig[]>(
    [],
  );
  const [showGrid, setShowGrid] = React.useState(true);
  const [showTips, setShowTips] = React.useState(true);
  const [currentButton, setCurrentButton] = React.useState('');
  const [currentScale, setCurrentScale] = React.useState(1);
  const [currentOpacity, setCurrentOpacity] = React.useState(1);
  const [currentShow, setCurrentShow] = React.useState(true);
  const [showButtonModal, setShowButtonModal] = React.useState(false);
  const [reloadKey, setReloadKey] = React.useState(Date.now());
  const [chromeCollapsed, setChromeCollapsed] = React.useState(false);

  React.useEffect(() => {
    if (!visible) {
      return;
    }
    const defaults = buildDefaultButtons();
    setDefaultButtons(defaults);
    const layouts = getGamepadLayouts();
    const layout = layouts[profileName];
    if (layout && Array.isArray(layout)) {
      const withDPad = ensureVirtualDPadLayoutButton(
        layout,
        createDefaultVirtualDPadButton(
          15,
          Dimensions.get('window').height - 175,
          160,
          160,
        ),
      );
      const withMacro = ensureMacroLayoutButton(
        withDPad,
        createDefaultMacroLayoutButton(
          Dimensions.get('window').width,
          Dimensions.get('window').height,
        ),
      );
      setButtons(withMacro.map(button => ({...button})));
    } else {
      setButtons(defaults.map(button => ({...button})));
    }
    setShowGrid(true);
    setShowTips(true);
    setChromeCollapsed(false);
    setReloadKey(Date.now());
  }, [visible, profileName]);

  if (!visible) {
    return null;
  }

  const handleDrag = (name: string, x: number, y: number) => {
    const next = buttons.map(button => {
      if (button.name === name) {
        return {...button, x: Math.round(x), y: Math.round(y)};
      }
      return button;
    });
    setButtons(next);
  };

  const handleChangeSize = (scale: number) => {
    const next = buttons.map(button =>
      button.name === currentButton ? {...button, scale} : button,
    );
    setButtons(next);
  };

  const handleChangeOpacity = (opacity: number) => {
    const next = buttons.map(button =>
      button.name === currentButton ? {...button, opacity} : button,
    );
    setButtons(next);
  };

  const resolveOpacity = (button: ButtonConfig) => button.opacity ?? 1;

  const openButtonOptions = (button: ButtonConfig) => {
    setCurrentButton(button.name);
    setCurrentScale(button.scale ?? 1);
    setCurrentOpacity(resolveOpacity(button));
    setCurrentShow(button.show ?? true);
    setShowButtonModal(true);
  };

  const handleChangeShow = (value: boolean) => {
    setCurrentShow(value);
    const next = buttons.map(button =>
      button.name === currentButton ? {...button, show: value} : button,
    );
    setButtons(next);
  };

  const handleReset = () => {
    setButtons(defaultButtons.map(button => ({...button})));
    setReloadKey(Date.now());
  };

  const handleSave = () => {
    onSave(buttons);
  };

  const renderButtonOptions = () => {
    return (
      <Portal>
        <Modal
          visible={showButtonModal}
          onDismiss={() => setShowButtonModal(false)}
          contentContainerStyle={styles.modal}>
          <Card>
            <Card.Content>
              <View style={styles.title}>
                <Text>
                  {t('Size')}: {currentScale}
                </Text>
                <Divider style={styles.divider} />
              </View>
              <Slider
                value={currentScale}
                minimumValue={0.5}
                maximumValue={isStickButton(currentButton) ? 2.5 : 4}
                step={0.1}
                onValueChange={val => {
                  const _val = Math.round(val * 10) / 10;
                  setCurrentScale(_val);
                  handleChangeSize(_val);
                }}
                minimumTrackTintColor={theme.colors.primary}
                maximumTrackTintColor="grey"
              />

              <View style={styles.title}>
                <Text>
                  {t('Opacity')}: {Math.round(currentOpacity * 100)}%
                </Text>
                <Divider style={styles.divider} />
              </View>
              <Slider
                value={currentOpacity}
                minimumValue={0.1}
                maximumValue={1}
                step={0.05}
                onValueChange={val => {
                  const _val = Math.round(val * 20) / 20;
                  setCurrentOpacity(_val);
                  handleChangeOpacity(_val);
                }}
                minimumTrackTintColor={theme.colors.primary}
                maximumTrackTintColor="grey"
              />

              <View style={styles.title}>
                <Text>{t('ShowTitle')}</Text>
                <Divider style={styles.divider} />
              </View>
              <RadioButton.Group
                onValueChange={val => handleChangeShow(val === 'true')}
                value={currentShow ? 'true' : 'false'}>
                <RadioButton.Item label={t('Show')} value="true" />
                <RadioButton.Item label={t('Hide')} value="false" />
              </RadioButton.Group>
            </Card.Content>
          </Card>
        </Modal>
      </Portal>
    );
  };

  const renderTipsModal = () => (
    <Portal>
      <Modal
        visible={showTips}
        onDismiss={() => setShowTips(false)}
        contentContainerStyle={styles.modal}>
        <Card>
          <Card.Content>
            <Text>
              TIPS1:{' '}
              {t(
                'The position of custom virtual buttons may have discrepancies with actual rendering. Please refer to the actual effect for accuracy',
              )}
            </Text>
            <Text>
              TIPS2: {t('Click on an element to set its size and display')}
            </Text>
            <Text>TIPS3: {t('Drag elements to adjust their position')}</Text>
          </Card.Content>
        </Card>
      </Modal>
    </Portal>
  );

  const renderButtons = () => (
    <>
      {buttons.map(button => {
        if (isStickButton(button.name)) {
          if (!button.show) {
            return null;
          }
          const stickSize = Math.round(
            STICK_PREVIEW_SIZE * (button.scale ?? 1),
          );
          return (
            <Draggable
              x={button.x}
              y={button.y}
              key={button.name + reloadKey}
              renderSize={stickSize}
              onShortPressRelease={() => openButtonOptions(button)}
              onDragRelease={(_, __, bounds) => {
                handleDrag(button.name, bounds.left, bounds.top);
                setReloadKey(Date.now());
              }}>
              <View style={{opacity: resolveOpacity(button)}}>
                <View
                  style={[
                    styles.stickBase,
                    {
                      width: stickSize,
                      height: stickSize,
                      borderRadius: stickSize / 2,
                    },
                  ]}>
                  <View
                    style={[
                      styles.stickHandle,
                      {
                        width: stickSize * 0.45,
                        height: stickSize * 0.45,
                        borderRadius: stickSize * 0.225,
                      },
                    ]}
                  />
                </View>
              </View>
            </Draggable>
          );
        }
        if (!button.show) {
          return null;
        }
        return (
          <Draggable
            x={button.x}
            y={button.y}
            key={button.name + reloadKey}
            onShortPressRelease={() => openButtonOptions(button)}
            onDragRelease={(_, __, bounds) => {
              handleDrag(button.name, bounds.left, bounds.top);
              setReloadKey(Date.now());
            }}>
            <View style={{opacity: resolveOpacity(button)}}>
              <GamepadButton
                name={button.name}
                width={button.width ?? 50}
                height={button.height ?? 50}
                scale={button.scale ?? 1}
              />
            </View>
          </Draggable>
        );
      })}
    </>
  );

  const renderToolbar = () => (
    <View
      style={[styles.toolbarWrap, {top: Math.max(insets.top + 8, 76)}]}
      pointerEvents="box-none">
      {chromeCollapsed ? (
        <IconButton
          mode="contained"
          icon="tune"
          size={18}
          onPress={() => setChromeCollapsed(false)}
        />
      ) : (
        <View style={styles.toolbar}>
          <Text style={styles.profileText} numberOfLines={1}>
            {profileName || t('Default')}
          </Text>
          <View style={styles.toolbarSeparator} />
          <Button
            mode="text"
            compact
            icon="content-save"
            textColor="#fff"
            labelStyle={styles.toolbarLabel}
            style={styles.toolbarButton}
            onPress={handleSave}>
            {t('Save')}
          </Button>
          <Button
            mode="text"
            compact
            icon="backup-restore"
            textColor="#fff"
            labelStyle={styles.toolbarLabel}
            style={styles.toolbarButton}
            onPress={handleReset}>
            {t('Reset')}
          </Button>
          <Button
            mode="text"
            compact
            icon="close"
            textColor="#fff"
            labelStyle={styles.toolbarLabel}
            style={styles.toolbarButton}
            onPress={onCancel}>
            {t('Cancel')}
          </Button>
          <IconButton
            icon={showGrid ? 'grid' : 'grid-off'}
            size={20}
            iconColor="#fff"
            style={styles.collapseButton}
            onPress={() => setShowGrid(!showGrid)}
          />
          <IconButton
            icon="chevron-up"
            size={20}
            iconColor="#fff"
            style={styles.collapseButton}
            onPress={() => setChromeCollapsed(true)}
          />
        </View>
      )}
    </View>
  );

  return (
    <Portal>
      <View style={styles.overlay}>
        {renderTipsModal()}
        {renderButtonOptions()}

        {showGrid && <GridBackground gridSize={20} />}

        {renderToolbar()}

        {renderButtons()}
      </View>
    </Portal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    zIndex: 999,
  },
  modal: {
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    marginLeft: '25%',
    marginRight: '25%',
  },
  title: {
    paddingTop: 10,
    paddingBottom: 10,
  },
  divider: {
    marginTop: 10,
  },
  toolbarWrap: {
    position: 'absolute',
    top: 8,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 1000,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.62)',
    borderRadius: 24,
    paddingLeft: 10,
    paddingRight: 4,
    paddingVertical: 2,
    maxWidth: '92%',
  },
  toolbarButton: {
    marginHorizontal: 0,
  },
  toolbarLabel: {
    fontSize: 12,
    marginHorizontal: 4,
  },
  toolbarSeparator: {
    width: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
    marginVertical: 8,
    marginLeft: 10,
    backgroundColor: 'rgba(255,255,255,0.35)',
  },
  collapseButton: {
    margin: 0,
  },
  stickBase: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.9)',
    backgroundColor: 'rgba(255,255,255,0.35)',
  },
  stickHandle: {
    backgroundColor: '#fff',
  },
  profileText: {
    color: '#fff',
    fontSize: 12,
    maxWidth: 180,
  },
});

export default VirtualGamepadEditor;
