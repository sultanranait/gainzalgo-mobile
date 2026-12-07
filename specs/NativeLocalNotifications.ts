import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

// Local notifications for alerts, written natively for each platform:
// android/app/src/main/java/com/sultanrana/gainzalgocharts/LocalNotificationsModule.kt
// ios/GainzAlgoCharts/RCTNativeLocalNotifications.mm
export interface Spec extends TurboModule {
  /** 'granted', 'denied' or 'undetermined' */
  getStatus(): Promise<string>;
  requestPermission(): Promise<boolean>;
  show(title: string, body: string): void;
}

export default TurboModuleRegistry.getEnforcing<Spec>('NativeLocalNotifications');
