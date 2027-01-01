import { launcherModule, NativeClockView } from '@/features/apps/launcher-runtime.web';
import { isDemoMode } from '@/features/preview/environment.web';
import { demoPackage } from '@/features/preview/fixtures';
import { createDemoLauncherModule } from '@/features/preview/simulator';

describe('shared launcher preview', () => {
  it('selects a populated simulator and the fallback clock on web', async () => {
    expect(isDemoMode).toBe(true);
    expect(NativeClockView).toBeNull();
    const apps = await launcherModule.getInstalledApps();
    expect(apps.some((app) => app.packageName === demoPackage('gmail'))).toBe(true);
    expect(await launcherModule.getAppShortcuts(demoPackage('gmail'))).toContainEqual(
      expect.objectContaining({ label: 'Compose' })
    );
    expect(await launcherModule.getAppShortcuts('missing')).toEqual([]);
  });

  it('keeps the simulated Home role local to one session', async () => {
    const first = createDemoLauncherModule();
    await first.requestDefaultLauncher();
    expect((await first.getLauncherStatus()).isDefault).toBe(true);
    expect((await createDemoLauncherModule().getLauncherStatus()).isDefault).toBe(false);
  });
});
