/** Build label shown in the bug-report panel (set EXPO_PUBLIC_BUILD when publishing; see package.json publish:playtest). */
export const BUILD: string = process.env.EXPO_PUBLIC_BUILD || 'dev';
