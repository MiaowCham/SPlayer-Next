import type { SettingCategory } from "@/types/settings-schema";
import generalCategory from "./categories/general";
import appearanceCategory from "./categories/appearance";
import playerCategory from "./categories/player";
import lyricCategory from "./categories/lyric";
import externalLyricCategory from "./categories/externalLyric";
import platformCategory from "./categories/platform";
import storageDownloadCategory from "./categories/storageDownload";
import servicesMoreCategory from "./categories/servicesMore";
import pluginsCategory from "./categories/plugins";
import { updateSection } from "./sections/update";
import AboutSettings from "@/components/settings/custom/AboutSettings.vue";
import IconLucideInfo from "~icons/lucide/info";

export const settingsSchema: SettingCategory[] = [
  generalCategory,
  appearanceCategory,
  playerCategory,
  lyricCategory,
  externalLyricCategory,
  platformCategory,
  storageDownloadCategory,
  servicesMoreCategory,
  pluginsCategory,
  { id: "about", icon: IconLucideInfo, component: AboutSettings, sections: [updateSection] },
];
