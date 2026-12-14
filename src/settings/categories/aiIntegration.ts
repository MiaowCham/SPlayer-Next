import type { SettingSection } from "@/types/settings-schema";
import McpConfigDialog from "@/components/settings/custom/McpConfigDialog.vue";
import McpStatusCard from "@/components/settings/custom/McpStatusCard.vue";
import { lazySetting } from "@/settings/lazySetting";
import IconLucideCpu from "~icons/lucide/cpu";
import IconLucidePlug from "~icons/lucide/plug";

const aiSections: SettingSection[] = [
  {
    id: "aiModel",
    group: "settings.group.aiIntegration",
    icon: IconLucideCpu,
    tag: { text: "Beta" },
    items: [
      {
        key: "aiModelConfig",
        type: "custom",
        component: lazySetting(() => import("@/components/settings/custom/AiModelConfig.vue")),
        fullWidth: true,
        searchable: false,
      },
    ],
  },
  {
    id: "mcp",
    group: "settings.group.aiIntegration",
    icon: IconLucidePlug,
    tag: { text: "Beta" },
    items: [
      {
        key: "mcpStatusCard",
        type: "custom",
        component: McpStatusCard,
        fullWidth: true,
        searchable: false,
      },
      {
        key: "mcpEnabled",
        type: "switch",
        binding: { store: "settings", path: "system.mcp.enabled" },
        defaultValue: false,
        hideChildren: true,
        children: [
          {
            key: "mcpPort",
            type: "number",
            binding: { store: "settings", path: "system.mcp.port" },
            min: 1024,
            max: 65535,
            defaultValue: 14559,
          },
          {
            key: "mcpConfigDetails",
            type: "custom",
            component: McpConfigDialog,
          },
        ],
      },
    ],
  },
];
export default aiSections;
