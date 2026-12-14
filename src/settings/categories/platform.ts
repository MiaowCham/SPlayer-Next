import streamingSections from "./streaming";
import type { SettingCategory, SettingItem } from "@/types/settings-schema";
import { defaultSystemConfig } from "@shared/defaults/settings";
import type { Platform } from "@shared/types/platform";
import { lazySetting } from "@/settings/lazySetting";
import IconLucideUserRoundCog from "~icons/lucide/user-round-cog";

const PlatformAccount = lazySetting(
  () => import("@/components/settings/custom/PlatformAccount.vue"),
);

/**
 * 复用账号设置行和登录方式的搜索词
 * @param key - 设置项键名
 * @param platform - 音乐平台
 * @param keywords - 平台独有的登录方式
 * @returns 账号设置项
 */
const accountItem = (key: string, platform: Platform, keywords: string[] = []): SettingItem => ({
  key,
  type: "custom",
  component: PlatformAccount,
  componentProps: { platform },
  fullWidth: true,
  descriptionKey: "settings.platformLogin.desc",
  keywords: ["settings.platformLogin.loginQr", "settings.platformLogin.manualCookie", ...keywords],
});

const platformCategory: SettingCategory = {
  id: "platformConfig",
  icon: IconLucideUserRoundCog,
  items: [
    accountItem("ncmAccount", "netease", ["login.autoFetch"]),
    accountItem("qmAccount", "qqmusic", [
      "settings.platformLogin.loginQrQQ",
      "settings.platformLogin.loginQrWX",
    ]),

    accountItem("kgAccount", "kugou"),
  ],
  sections: [
    {
      id: "platformConfig",
      icon: IconLucideUserRoundCog,
      items: [],
      sections: [
        {
          id: "ncm",
          group: "settings.sectionGroup.ncm",
          items: [
            {
              key: "neteaseScrobbleEnabled",
              type: "switch",
              binding: { store: "settings", path: "system.system.neteaseScrobbleEnabled" },
              defaultValue: false,
              tag: { text: "Beta" },
              confirm: {
                when: (next) => next === true,
                titleKey: "settings.confirm.enableTitle",
                contentKey: "settings.confirm.scrobbleRiskContent",
                type: "warning",
              },
              children: [
                {
                  key: "neteaseScrobbleMode",
                  type: "select",
                  binding: { store: "settings", path: "system.system.neteaseScrobbleMode" },
                  options: [
                    { value: "legacy", labelKey: "settings.neteaseScrobbleMode.legacy" },
                    { value: "ncbl", labelKey: "settings.neteaseScrobbleMode.ncbl" },
                  ],
                  defaultValue: "legacy",
                },
              ],
            },
          ],
        },
        {
          id: "kg",
          group: "settings.sectionGroup.kg",
          items: [
            {
              key: "kugouLoginVersion",
              type: "select",
              binding: { store: "settings", path: "system.system.kugouLoginVersion" },
              options: [
                { value: "standard", labelKey: "settings.kugouLoginVersion.standard" },
                { value: "concept", labelKey: "settings.kugouLoginVersion.concept" },
              ],
              defaultValue: defaultSystemConfig.system.kugouLoginVersion,
              tag: { text: "Beta" },
              confirm: {
                titleKey: "settings.confirm.kugouLoginVersionTitle",
                contentKey: "settings.confirm.kugouLoginVersionContent",
                type: "warning",
              },
            },
          ],
        },
      ],
    },
    ...streamingSections,
  ],
};

export default platformCategory;
