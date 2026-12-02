import React from 'react';
import {
  StyleSheet,
  View,
  Image,
  Platform,
  useWindowDimensions,
} from 'react-native';
import {
  Card,
  Text,
  Button,
  Menu,
  IconButton,
  useTheme,
} from 'react-native-paper';
import {useTranslation} from 'react-i18next';
import {SvgXml} from 'react-native-svg';
import icons from '../common/svg';
import {getSettings} from '../store/settingStore';

const ConsoleItem = (props: any) => {
  const {t} = useTranslation();
  const theme = useTheme();
  const settings = getSettings();
  const {width} = useWindowDimensions();
  const isWide = width > 600;
  const compact = !!props.compact;

  const [menuVisible, setMenuVisible] = React.useState(false);
  const openMenu = () => setMenuVisible(true);
  const closeMenu = () => setMenuVisible(false);

  const consoleItem = props.consoleItem;

  const renderImage = () => {
    const type = consoleItem.consoleType;
    if (type === 'XboxSeriesX') {
      return (
        <Image
          source={require('../assets/console/series-x.png')}
          style={
            compact
              ? styles.consoleImageCompact
              : [styles.consoleImage, isWide && styles.consoleImageWide]
          }
          resizeMode="contain"
        />
      );
    } else if (type === 'XboxSeriesS') {
      return (
        <Image
          source={require('../assets/console/series-s.png')}
          style={
            compact
              ? styles.consoleImageCompact
              : [styles.consoleImage, isWide && styles.consoleImageWide]
          }
          resizeMode="contain"
        />
      );
    } else {
      return (
        <SvgXml
          xml={icons.ConsoleIcon}
          width={compact ? 52 : '100%'}
          height={compact ? 52 : 80}
        />
      );
    }
  };

  const renderPowerState = () => {
    if (consoleItem.powerState === 'On') {
      return (
        <Text
          style={[
            styles.green,
            compact ? styles.compactState : styles.textCenter,
            compact && styles.compactStateText,
          ]}>
          {t('Powered on')}
        </Text>
      );
    } else if (consoleItem.powerState === 'ConnectedStandby') {
      return (
        <Text
          style={[
            styles.yellow,
            compact ? styles.compactState : styles.textCenter,
            compact && styles.compactStateText,
          ]}>
          {t('Standby')}
        </Text>
      );
    }
    return (
      <Text
        style={[
          styles.red,
          compact ? styles.compactState : styles.textCenter,
          compact && styles.compactStateText,
        ]}>
        {consoleItem.powerState}
      </Text>
    );
  };

  const isFocused = !!props.isFocused;

  const powerOnAndStream =
    settings.power_on && consoleItem.powerState === 'ConnectedStandby';

  const actionButton = (
    <Button
      compact={compact}
      mode={Platform.isTV || isFocused ? 'elevated' : 'outlined'}
      style={[
        styles.actionButton,
        theme.dark && styles.actionButtonDark,
        compact && styles.actionButtonCompact,
        isFocused && styles.actionButtonFocused,
      ]}
      labelStyle={[
        styles.actionButtonLabel,
        compact && styles.actionButtonLabelCompact,
        isFocused && styles.actionButtonLabelFocused,
      ]}
      onPress={powerOnAndStream ? props.onPoweronStream : props.onPress}>
      {powerOnAndStream ? t('Power on and start stream') : t('Start stream')}
    </Button>
  );

  const menu = (
    <Menu
      visible={menuVisible}
      onDismiss={closeMenu}
      anchor={
        <IconButton
          icon="dots-vertical"
          size={compact ? 18 : 24}
          style={compact ? styles.compactMenuButton : undefined}
          onPress={openMenu}
        />
      }>
      <Menu.Item
        onPress={() => {
          closeMenu();
          props.onPoweron && props.onPoweron();
        }}
        title={t('Powered on')}
      />
      <Menu.Item
        onPress={() => {
          closeMenu();
          props.onPoweroff && props.onPoweroff();
        }}
        title={t('Powered off')}
      />
    </Menu>
  );

  return (
    <Card
      mode="contained"
      style={[
        styles.card,
        theme.dark && styles.cardDark,
        compact && styles.cardCompact,
        isFocused && styles.cardFocused,
        isFocused && compact && styles.cardFocusedCompact,
      ]}>
      <Card.Content
        style={[styles.cardContent, compact && styles.cardContentCompact]}>
        {compact ? (
          <View style={styles.compactRow}>
            <View style={styles.compactThumb}>{renderImage()}</View>
            <View style={styles.compactInfo}>
              <Text
                variant="titleSmall"
                numberOfLines={1}
                style={styles.compactName}>
                {consoleItem.deviceName}
              </Text>
              <View style={styles.compactMetaRow}>
                <Text
                  variant="labelSmall"
                  numberOfLines={1}
                  style={styles.compactMeta}>
                  {consoleItem.consoleType}
                </Text>
                <Text variant="labelSmall" style={styles.compactMetaDot}>
                  ·
                </Text>
                {renderPowerState()}
              </View>
              <Text
                variant="labelSmall"
                numberOfLines={1}
                style={[
                  styles.serverId,
                  styles.compactServerId,
                  theme.dark && styles.serverIdDark,
                ]}>
                {consoleItem.serverId}
              </Text>
            </View>
            <View style={styles.compactActions}>
              {actionButton}
              {menu}
            </View>
          </View>
        ) : (
          <>
            <View style={styles.menuContainer}>{menu}</View>

            <View style={styles.consoleInfos}>
              <Text variant="titleLarge" style={styles.textCenter}>
                {consoleItem.deviceName}
              </Text>
              <View style={styles.image}>{renderImage()}</View>
              <View>
                <Text variant="titleMedium" style={styles.textCenter}>
                  {consoleItem.consoleType}
                </Text>
                <Text
                  variant="labelSmall"
                  style={[
                    styles.textCenter,
                    styles.serverId,
                    theme.dark && styles.serverIdDark,
                  ]}>
                  ({consoleItem.serverId})
                </Text>
                {renderPowerState()}
              </View>
            </View>
            <View style={styles.footer}>{actionButton}</View>
          </>
        )}
      </Card.Content>
    </Card>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 18,
    transform: [{scale: 1}],
    backgroundColor: 'rgba(255, 255, 255, 0.68)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.56)',
    overflow: 'hidden',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 10,
    },
    shadowOpacity: 0.12,
    shadowRadius: 24,
  },
  cardDark: {
    backgroundColor: 'rgba(18, 20, 32, 0.84)',
    borderColor: 'rgba(255, 255, 255, 0.12)',
    shadowOpacity: 0.32,
  },
  cardCompact: {
    borderRadius: 14,
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.18,
    shadowRadius: 10,
    elevation: 2,
  },
  cardContent: {
    padding: 16,
  },
  cardContentCompact: {
    padding: 0,
  },
  green: {
    color: '#36B728',
  },
  yellow: {
    color: '#D1BE02',
  },
  red: {
    color: '#dc2626',
  },
  image: {},
  consoleImage: {
    width: '100%',
    height: 130,
  },
  consoleImageWide: {
    height: 150,
  },
  consoleImageCompact: {
    width: 46,
    height: 46,
  },
  textCenter: {
    textAlign: 'center',
  },
  serverId: {
    color: 'rgba(120, 120, 136, 0.88)',
  },
  serverIdDark: {
    color: 'rgba(214, 216, 232, 0.62)',
  },
  consoleInfos: {},
  footer: {
    paddingTop: 10,
  },
  actionButton: {
    borderColor: 'rgba(16, 124, 16, 0.42)',
    backgroundColor: 'rgba(255, 255, 255, 0.32)',
  },
  actionButtonDark: {
    borderColor: 'rgba(110, 235, 131, 0.28)',
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
  },
  actionButtonCompact: {
    borderRadius: 10,
    minWidth: 0,
  },
  actionButtonLabel: {
    marginHorizontal: 0,
    fontWeight: '700',
  },
  actionButtonLabelCompact: {
    fontSize: 11,
    marginHorizontal: 6,
    marginVertical: 2,
  },
  footerControl: {
    marginHorizontal: 2,
    backgroundColor: 'red',
  },
  menuContainer: {
    position: 'absolute',
    top: 0,
    right: 0,
    zIndex: 1,
  },
  cardFocused: {
    borderWidth: 3,
    borderColor: '#FFFFFF',
    transform: [{scale: 1.04}],
    elevation: 12,
    shadowColor: '#FFFFFF',
    shadowOpacity: 0.8,
    shadowRadius: 16,
    zIndex: 99,
  },
  cardFocusedCompact: {
    transform: [{scale: 1.02}],
    shadowRadius: 8,
  },
  actionButtonFocused: {
    backgroundColor: '#107C10',
    borderColor: '#FFFFFF',
    borderWidth: 2,
  },
  actionButtonLabelFocused: {
    color: '#FFFFFF',
  },
  compactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  compactThumb: {
    width: 56,
    height: 56,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactInfo: {
    flex: 1,
    marginLeft: 10,
    marginRight: 6,
    justifyContent: 'center',
  },
  compactName: {
    fontWeight: '700',
  },
  compactMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 1,
  },
  compactMeta: {
    color: 'rgba(120, 120, 136, 0.95)',
    marginRight: 3,
  },
  compactMetaDot: {
    color: 'rgba(120, 120, 136, 0.7)',
    marginRight: 3,
  },
  compactState: {
    textAlign: 'left',
  },
  compactStateText: {
    fontSize: 10,
    fontWeight: '600',
  },
  compactServerId: {
    fontSize: 10,
    marginTop: 1,
  },
  compactActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  compactMenuButton: {
    margin: 0,
    marginLeft: 2,
  },
});

export default React.memo(ConsoleItem, (prev, next) => {
  if (prev.isFocused !== next.isFocused) return false;
  if (prev.compact !== next.compact) return false;
  if (prev.consoleItem?.serverId !== next.consoleItem?.serverId) return false;
  if (prev.consoleItem?.powerState !== next.consoleItem?.powerState)
    return false;
  if (prev.consoleItem?.deviceName !== next.consoleItem?.deviceName)
    return false;
  if (prev.consoleItem?.consoleType !== next.consoleItem?.consoleType)
    return false;
  return true;
});
