export type AppUpdate = {
  kind: 'ota' | 'apk';
  version?: string;
  url?: string;
};
