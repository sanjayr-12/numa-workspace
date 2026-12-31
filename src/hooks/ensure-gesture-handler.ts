import { Platform, TurboModuleRegistry } from 'react-native';

export function ensureGestureHandlerModule(): void {
  if (Platform.OS === 'android') {
    // Gesture Handler 3.3.0's root view reads a JSI global injected only after this TurboModule is
    // instantiated; release builds can skip the lazy import chain and mount it with module ID -1.
    TurboModuleRegistry.getEnforcing('RNGestureHandlerModule');
  }
}
