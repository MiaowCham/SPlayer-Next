import type { SettingCategory } from "@/types/settings-schema";
import PluginImport from "@/components/settings/custom/PluginImport.vue";
import { lazySetting } from "@/settings/lazySetting";
import IconLucidePuzzle from "~icons/lucide/puzzle";
import IconLucidePackagePlus from "~icons/lucide/package-plus";

const pluginsCategory: SettingCategory = {
  id: "plugins",
  icon: IconLucidePuzzle,
  items: [
    {
      key: "pluginImport",
      icon: IconLucidePackagePlus,
      tag: { text: "Beta" },
      type: "custom",
      component: PluginImport,
      fullWidth: true,
      descriptionKey: "settings.plugins.hint",
      keywords: ["settings.plugins.importLocal", "settings.plugins.importFromUrl"],
    },
    {
      key: "pluginList",
      type: "custom",
      component: lazySetting(() => import("@/components/settings/custom/PluginList.vue")),
      fullWidth: true,
      keywords: ["settings.plugins.uninstall", "settings.plugins.install"],
    },
  ],
};

export default pluginsCategory;
