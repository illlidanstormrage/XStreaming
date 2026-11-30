import React from 'react';
import {Pressable, StyleSheet} from 'react-native';
import {Text, useTheme} from 'react-native-paper';
import Ionicons from 'react-native-vector-icons/Ionicons';

type Props = {
  sectionKey: string;
  title: string;
  collapsed: boolean;
  onToggle: (sectionKey: string) => void;
};

const SettingsSectionHeader: React.FC<Props> = React.memo(
  ({sectionKey, title, collapsed, onToggle}) => {
    const theme = useTheme();
    const color = theme.colors.primary;

    return (
      <Pressable
        onPress={() => onToggle(sectionKey)}
        accessibilityRole="button"
        accessibilityState={{expanded: !collapsed}}
        hitSlop={{top: 6, bottom: 6, left: 8, right: 8}}
        style={({pressed}) => [
          styles.container,
          pressed && {
            backgroundColor: theme.dark
              ? 'rgba(255, 255, 255, 0.08)'
              : 'rgba(0, 0, 0, 0.05)',
          },
        ]}>
        <Text
          variant="titleLarge"
          numberOfLines={2}
          style={[styles.title, {color}]}>
          {title}
        </Text>
        <Ionicons
          name={collapsed ? 'chevron-down-outline' : 'chevron-up-outline'}
          size={20}
          color={color}
        />
      </Pressable>
    );
  },
);

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: 8,
    paddingHorizontal: 7,
    paddingVertical: 12,
    marginTop: 4,
    borderRadius: 10,
  },
  title: {
    flexShrink: 1,
    marginRight: 8,
  },
});

export default SettingsSectionHeader;
