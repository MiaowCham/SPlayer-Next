import type { SettingCategory } from "@/types/settings-schema";
import { useSettingsStore } from "@/stores/settings";
import DownloadDirConfig from "@/components/settings/custom/DownloadDirConfig.vue";
import FileCacheManager from "@/components/settings/custom/FileCacheManager.vue";
import DbCacheManager from "@/components/settings/custom/DbCacheManager.vue";
import IconLucideHardDrive from "~icons/lucide/hard-drive";
import IconLucideFolderDown from "~icons/lucide/folder-down";
import IconLucideDownload from "~icons/lucide/download";
import IconLucideTag from "~icons/lucide/tag";
import IconLucideDisc3 from "~icons/lucide/disc-3";
import IconLucideDatabase from "~icons/lucide/database";

const storageDownloadCategory: SettingCategory = {
  id: "storageDownload",
  icon: IconLucideHardDrive,
  sections: [
    {
      id: "downloadLocation",
      icon: IconLucideFolderDown,
      group: "settings.sectionGroup.download",
      items: [
        {
          key: "downloadEnabled",
          type: "switch",
          binding: { store: "settings", path: "system.download.enabled" },
          defaultValue: false,
          hideDescription: true,
        },
        {
          key: "downloadDir",
          type: "custom",
          component: DownloadDirConfig,
          fullWidth: true,
        },
      ],
    },
    {
      id: "downloadGeneral",
      icon: IconLucideDownload,
      group: "settings.sectionGroup.download",
      items: [
        {
          key: "downloadQuality",
          type: "select",
          binding: { store: "settings", path: "system.download.quality" },
          options: [
            { value: "hi-res", label: "Hi-Res" },
            { value: "lossless", label: "Lossless" },
            { value: "hq", label: "HQ" },
            { value: "sq", label: "SQ" },
            { value: "lq", label: "LQ" },
          ],
          defaultValue: "lossless",
        },
        {
          key: "askQualityBeforeDownload",
          type: "switch",
          binding: { store: "settings", path: "system.download.askQualityBeforeDownload" },
          defaultValue: true,
        },
        {
          key: "downloadUsePlayback",
          type: "switch",
          binding: { store: "settings", path: "system.download.usePlaybackForDownload" },
          defaultValue: false,
        },
        {
          key: "downloadFileTemplate",
          type: "select",
          binding: { store: "settings", path: "system.download.fileTemplate" },
          options: [
            { value: "{title}", labelKey: "settings.downloadFileTemplate.titleOnly" },
            { value: "{artist} - {title}", labelKey: "settings.downloadFileTemplate.artistTitle" },
            { value: "{title} - {artist}", labelKey: "settings.downloadFileTemplate.titleArtist" },
          ],
          defaultValue: "{artist} - {title}",
        },
        {
          key: "downloadFolderScheme",
          type: "select",
          binding: { store: "settings", path: "system.download.folderScheme" },
          options: [
            { value: "none", labelKey: "settings.downloadFolderScheme.none" },
            { value: "artist", labelKey: "settings.downloadFolderScheme.artist" },
            { value: "artist-album", labelKey: "settings.downloadFolderScheme.artistAlbum" },
          ],
          defaultValue: "none",
        },
        {
          key: "downloadOverwrite",
          type: "select",
          binding: { store: "settings", path: "system.download.overwritePolicy" },
          options: [
            { value: "rename", labelKey: "settings.downloadOverwrite.rename" },
            { value: "overwrite", labelKey: "settings.downloadOverwrite.overwrite" },
            { value: "skip", labelKey: "settings.downloadOverwrite.skip" },
          ],
          defaultValue: "rename",
        },
      ],
    },
    {
      id: "downloadTags",
      icon: IconLucideTag,
      group: "settings.sectionGroup.download",
      items: [
        {
          key: "downloadLyricFormat",
          type: "select",
          binding: { store: "settings", path: "system.download.lyricFileFormat" },
          options: [
            { value: "lrc", labelKey: "settings.downloadLyricFormat.lrc" },
            { value: "enhanced-lrc", labelKey: "settings.downloadLyricFormat.enhanced" },
          ],
          defaultValue: "enhanced-lrc",
        },
        {
          key: "downloadEmbedCover",
          type: "switch",
          binding: { store: "settings", path: "system.download.embedCover" },
          defaultValue: true,
        },
        {
          key: "downloadEmbedMeta",
          type: "switch",
          binding: { store: "settings", path: "system.download.embedMeta" },
          defaultValue: true,
        },
        {
          key: "downloadEmbedLyric",
          type: "switch",
          binding: { store: "settings", path: "system.download.embedLyric" },
          defaultValue: true,
        },
        {
          key: "downloadWriteLrc",
          type: "switch",
          binding: { store: "settings", path: "system.download.writeLrc" },
          defaultValue: false,
        },
        {
          key: "downloadSaveTtml",
          type: "switch",
          binding: { store: "settings", path: "system.download.saveTtml" },
          defaultValue: false,
        },
      ],
    },
    {
      id: "songCache",
      icon: IconLucideDisc3,
      group: "settings.sectionGroup.localCache",
      items: [
        {
          key: "enableSongCache",
          type: "switch",
          binding: { store: "settings", path: "system.cache.songCache.enabled" },
          defaultValue: false,
          confirm: {
            when: (next) => {
              if (next !== false) return false;
              const player = useSettingsStore().player;
              return player.preloadNextTrack || player.transitionMode !== "none";
            },
            titleKey: "settings.confirm.disableSongCacheTitle",
            contentKey: "settings.confirm.disableSongCacheContent",
            type: "warning",
          },
          action: (enabled) => {
            if (enabled !== false) return;
            const player = useSettingsStore().player;
            player.preloadNextTrack = false;
            player.transitionMode = "none";
          },
          children: [
            {
              key: "cacheStreaming",
              type: "switch",
              binding: { store: "settings", path: "system.cache.songCache.cacheStreaming" },
              defaultValue: false,
            },
            {
              key: "songCacheSizeLimit",
              type: "slider",
              binding: { store: "settings", path: "system.cache.songCache.sizeLimitGb" },
              min: 0,
              max: 50,
              step: 1,
              marks: {
                0: "∞",
                10: "10G",
                20: "20G",
                50: "50G",
              },
              defaultValue: 10,
            },
          ],
          childrenCondition: () => useSettingsStore().system.cache?.songCache?.enabled === true,
        },
      ],
    },
    {
      id: "cache",
      icon: IconLucideHardDrive,
      group: "settings.sectionGroup.localCache",
      items: [
        {
          key: "motionCoverSizeLimit",
          type: "select",
          binding: { store: "settings", path: "system.cache.motionCoverSizeLimitMb" },
          options: [
            { value: 100, label: "100 MB" },
            { value: 300, label: "300 MB" },
            { value: 500, label: "500 MB" },
            { value: 1024, label: "1 GB" },
          ],
          defaultValue: 300,
        },
        {
          key: "fileCacheManager",
          type: "custom",
          component: FileCacheManager,
          fullWidth: true,
          keywords: ["settings.cacheDir.label", "settings.fileClearAll.label"],
        },
      ],
    },
    {
      id: "database",
      icon: IconLucideDatabase,
      group: "settings.sectionGroup.localCache",
      items: [
        {
          key: "dbCacheManager",
          type: "custom",
          component: DbCacheManager,
          fullWidth: true,
          keywords: ["settings.dbClearAll.label"],
        },
      ],
    },
  ],
};

export default storageDownloadCategory;
