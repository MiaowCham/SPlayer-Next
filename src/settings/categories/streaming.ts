import type { SettingCategory } from "@/types/settings-schema";
import StreamingServerList from "@/components/settings/custom/StreamingServerList.vue";
import IconLucideLibrary from "~icons/lucide/library";
import IconLucideFolder from "~icons/lucide/folder";
import IconLucideServer from "~icons/lucide/server";
import IconLucideChartPie from "~icons/lucide/chart-pie";

const mediaSourceCategory: SettingCategory = {
  id: "mediaSource",
  icon: IconLucideLibrary,
  items: [
    {
      key: "includeRemoteStats",
      type: "switch",
      icon: IconLucideChartPie,
      binding: { store: "settings", path: "system.mediaSource.includeRemoteStats" },
      defaultValue: true,
    },
  ],
  sections: [
    {
      id: "streaming",
      icon: IconLucideFolder,
      items: [
        {
          key: "localMediaEnabled",
          type: "switch",
          binding: { store: "settings", path: "system.mediaSource.localEnabled" },
          defaultValue: true,
        },
        {
          key: "streamingEnabled",
          type: "switch",
          binding: { store: "settings", path: "system.streaming.enabled" },
          defaultValue: true,
        },
      ],
    },
    {
      id: "mediaServerManagement",
      icon: IconLucideServer,
      items: [
        {
          key: "streamingServerList",
          type: "custom",
          component: StreamingServerList,
          fullWidth: true,
          keywords: ["streaming.server.add", "streaming.server.test", "streaming.server.connect"],
        },
      ],
    },
  ],
};

export default mediaSourceCategory;
