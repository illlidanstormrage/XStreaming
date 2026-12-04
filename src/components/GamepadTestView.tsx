import {requireNativeComponent, ViewProps} from 'react-native';

type NativeStateEvent = {
  nativeEvent: {
    status?: string;
    buttons?: number;
    leftX?: number;
    leftY?: number;
    rightX?: number;
    rightY?: number;
    l2?: number;
    r2?: number;
  };
};

type Props = ViewProps & {
  swapDpad: boolean;
  onState: (event: NativeStateEvent) => void;
};

export default requireNativeComponent<Props>('GamepadTestView');
