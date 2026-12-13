// Starts Firefox with the add-on in a fixed development profile (.firefox-profile/)
// so API keys and settings survive a restart.
import path from "node:path";
import { cmd } from "web-ext";
// Not exposed via "exports", hence imported by file path.
import * as firefoxApp from "../node_modules/web-ext/lib/firefox/index.js";

const root = path.resolve(import.meta.dirname, "..");
const profileDir = path.join(root, ".firefox-profile");

await cmd.run(
  {
    sourceDir: path.join(root, "dist"),
    startUrl: ["https://www.youtube.com"],
    firefoxProfile: profileDir,
    profileCreateIfMissing: true,
    keepProfileChanges: true,
    pref: {
      // Otherwise temporarily installed add-ons lose their storage on exit.
      "extensions.webextensions.keepStorageOnUninstall": true,
      "extensions.webextensions.keepUuidOnUninstall": true,
    },
  },
  {
    firefoxApp: {
      ...firefoxApp,
      // Otherwise web-ext checks Firefox' profiles.ini here to see whether it is a real default profile.
      // Our profile always lives in the project folder, and macOS denies apps without permission
      // access to that file.
      useProfile: (profilePath, options) =>
        firefoxApp.useProfile(profilePath, { ...options, isFirefoxDefaultProfile: async () => false }),
    },
  },
);
