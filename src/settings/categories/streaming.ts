import type { SettingSection } from "@/types/settings-schema";
import { lazySetting } from "@/settings/lazySetting";
import IconLucideFolder from "~icons/lucide/folder";
import IconLucideServer from "~icons/lucide/server";
import IconLucideChartPie from "~icons/lucide/chart-pie";

const streamingSections: SettingSection[] = [
  {
    id: "includeRemoteStats",
    icon: IconLucideChartPie,
    group: "settings.sectionGroup.streaming",
    items: [
      {
        key: "includeRemoteStats",
        type: "switch",
        icon: IconLucideChartPie,
        binding: { store: "settings", path: "system.mediaSource.includeRemoteStats" },
        defaultValue: true,
      },
    ],
  },
  {
    id: "streaming",
    group: "settings.sectionGroup.streaming",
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
    group: "settings.sectionGroup.streaming",
    icon: IconLucideServer,
    items: [
      {
        key: "streamingServerList",
        type: "custom",
        component: lazySetting(
          () => import("@/components/settings/custom/StreamingServerList.vue"),
        ),
        fullWidth: true,
        keywords: ["streaming.server.add", "streaming.server.test", "streaming.server.connect"],
      },
    ],
  },
];

export default streamingSections;
