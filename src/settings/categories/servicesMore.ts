import aiSections from "./aiIntegration";
import type { SettingCategory } from "@/types/settings-schema";
import { useSettingsStore } from "@/stores/settings";
import { toast } from "@/composables/useToast";
import i18n from "@/i18n";
import ExternalApiStatusCard from "@/components/settings/custom/ExternalApiStatusCard.vue";
import LastfmPanel from "@/components/settings/custom/LastfmPanel.vue";
import { lazySetting } from "@/settings/lazySetting";
import SkipKeywordsConfig from "@/components/settings/custom/SkipKeywordsConfig.vue";
import IconLucideGlobe from "~icons/lucide/globe";
import IconLucideWifi from "~icons/lucide/wifi";
import IconLucideGamepad2 from "~icons/lucide/gamepad-2";
import IconLucideRadio from "~icons/lucide/radio";
import IconLucideWebhook from "~icons/lucide/webhook";
import IconLucideKeyboard from "~icons/lucide/keyboard";
import IconLucideSlidersHorizontal from "~icons/lucide/sliders-horizontal";
import IconLucideMonitor from "~icons/lucide/monitor";

const servicesMoreCategory: SettingCategory = {
  id: "servicesMore",
  icon: IconLucideGlobe,
  items: [
    {
      key: "systemMediaControls",
      type: "switch",
      icon: IconLucideMonitor,
      binding: { store: "settings", path: "system.media.systemMediaControls" },
      defaultValue: true,
    },
  ],
  sections: [
    {
      id: "network",
      icon: IconLucideWifi,
      group: "settings.sectionGroup.networkServices",
      items: [
        {
          key: "networkProxyProtocol",
          type: "select",
          binding: { store: "settings", path: "system.system.networkProxy.protocol" },
          options: [
            { value: "off", labelKey: "settings.networkProxyProtocol.off" },
            { value: "http", labelKey: "settings.networkProxyProtocol.http" },
            { value: "https", labelKey: "settings.networkProxyProtocol.https" },
            { value: "socks5", labelKey: "settings.networkProxyProtocol.socks5" },
          ],
          defaultValue: "off",
          childrenCondition: () => {
            const p = useSettingsStore().system.system.networkProxy.protocol;
            return p !== "off";
          },
          hideChildren: true,
          children: [
            {
              key: "networkProxyHost",
              type: "text",
              binding: { store: "settings", path: "system.system.networkProxy.host" },
              defaultValue: "127.0.0.1",
              placeholderKey: "settings.networkProxyHost.placeholder",
            },
            {
              key: "networkProxyPort",
              type: "number",
              binding: { store: "settings", path: "system.system.networkProxy.port" },
              min: 1,
              max: 65535,
              defaultValue: 7890,
            },
            {
              key: "networkProxyTest",
              type: "button",
              action: async () => {
                const { t } = i18n.global;
                try {
                  const ok = await window.api.system.testNetworkProxy();
                  if (ok) toast.success(t("settings.networkProxyTest.success"));
                  else toast.error(t("settings.networkProxyTest.failed"));
                } catch {
                  toast.error(t("settings.networkProxyTest.failed"));
                }
              },
            },
          ],
        },
        {
          key: "neteaseRealIp",
          type: "switch",
          binding: { store: "settings", path: "system.system.neteaseRealIp" },
          defaultValue: false,
        },
      ],
    },
    {
      id: "discord",
      icon: IconLucideGamepad2,
      group: "settings.sectionGroup.networkServices",
      items: [
        {
          key: "discordEnabled",
          type: "switch",
          binding: { store: "settings", path: "system.media.discord.enabled" },
          defaultValue: false,
          hideChildren: true,
          children: [
            {
              key: "discordShowWhenPaused",
              type: "switch",
              binding: { store: "settings", path: "system.media.discord.showWhenPaused" },
              defaultValue: false,
            },
            {
              key: "discordDisplayMode",
              type: "select",
              binding: { store: "settings", path: "system.media.discord.displayMode" },
              options: [
                { value: "name", labelKey: "settings.discordDisplayMode.name" },
                { value: "details", labelKey: "settings.discordDisplayMode.details" },
                { value: "state", labelKey: "settings.discordDisplayMode.state" },
              ],
              defaultValue: "name",
            },
          ],
        },
      ],
    },
    {
      id: "lastfm",
      icon: IconLucideRadio,
      group: "settings.sectionGroup.networkServices",
      items: [
        {
          key: "lastfmEnabled",
          type: "switch",
          binding: { store: "settings", path: "system.lastfm.enabled" },
          defaultValue: false,
          hideChildren: true,
          children: [
            {
              key: "lastfmAccount",
              type: "custom",
              component: LastfmPanel,
              fullWidth: true,
              keywords: ["settings.lastfm.connect", "settings.lastfm.disconnect"],
            },
            {
              key: "lastfmScrobble",
              type: "switch",
              binding: { store: "settings", path: "system.lastfm.scrobble" },
              defaultValue: true,
            },
            {
              key: "lastfmNowPlaying",
              type: "switch",
              binding: { store: "settings", path: "system.lastfm.nowPlaying" },
              defaultValue: true,
            },
            {
              key: "lastfmLoveSync",
              type: "switch",
              binding: { store: "settings", path: "system.lastfm.loveSync" },
              defaultValue: true,
            },
          ],
        },
      ],
    },
    {
      id: "externalApi",
      icon: IconLucideWebhook,
      group: "settings.sectionGroup.networkServices",
      tag: { text: "Beta" },
      items: [
        {
          key: "externalApiStatusCard",
          type: "custom",
          component: ExternalApiStatusCard,
          fullWidth: true,
          searchable: false,
        },
        {
          key: "externalApiEnabled",
          type: "switch",
          binding: { store: "settings", path: "system.externalApi.enabled" },
          defaultValue: false,
          hideChildren: true,
          children: [
            {
              key: "externalApiWs",
              type: "switch",
              binding: { store: "settings", path: "system.externalApi.wsEnabled" },
              defaultValue: false,
            },
            {
              key: "externalApiAllowLan",
              type: "switch",
              binding: { store: "settings", path: "system.externalApi.allowLan" },
              defaultValue: false,
            },
            {
              key: "externalApiPort",
              type: "number",
              binding: { store: "settings", path: "system.externalApi.port" },
              min: 1024,
              max: 65535,
              defaultValue: 14558,
            },
          ],
        },
      ],
    },
    ...aiSections,
    {
      id: "hotkeys",
      icon: IconLucideKeyboard,
      group: "settings.sectionGroup.shortcutsOther",
      items: [
        {
          key: "hotkeys",
          type: "custom",
          component: lazySetting(() => import("@/components/settings/custom/HotkeyConfig.vue")),
          fullWidth: true,
        },
      ],
    },
    {
      id: "preset",
      icon: IconLucideSlidersHorizontal,
      group: "settings.sectionGroup.shortcutsOther",
      items: [
        {
          key: "skipKeywordsSongs",
          type: "custom",
          component: SkipKeywordsConfig,
        },
        {
          key: "hideVipTag",
          type: "switch",
          binding: { store: "settings", path: "preset.hideVipTag" },
          defaultValue: false,
        },
        {
          key: "hideQualityTag",
          type: "switch",
          binding: { store: "settings", path: "preset.hideQualityTag" },
          defaultValue: false,
        },
        {
          key: "showSubtitle",
          type: "switch",
          binding: { store: "settings", path: "preset.showSubtitle" },
          defaultValue: true,
        },
      ],
    },
  ],
};

export default servicesMoreCategory;
