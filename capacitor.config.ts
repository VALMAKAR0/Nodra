import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "app.nodra.workspace",
  appName: "Nodra",
  webDir: "out",
  android: { allowMixedContent: false },
};

export default config;
