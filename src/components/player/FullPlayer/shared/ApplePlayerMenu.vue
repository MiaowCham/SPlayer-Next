<script setup lang="ts">
import type { Track } from "@shared/types/player";
import type { DropdownMenuItem } from "@/components/ui/SDropdownMenu.vue";
import { useDownload } from "@/composables/useDownload";
import { useFavorite } from "@/composables/useFavorite";
import { usePlaylistPicker } from "@/composables/usePlaylistPicker";
import { useTrackMenu } from "@/composables/useTrackMenu";
import { useSettingsDialog } from "@/settings/useSettingsDialog";
import { useMediaStore } from "@/stores/media";
import { useSettingsStore } from "@/stores/settings";
import { useStatusStore } from "@/stores/status";
import {
  canNavigateToResource,
  navigateToResource,
  type ResourceNavigationTarget,
} from "@/utils/navigate";
import { getValidArtists } from "@shared/utils/track";
import { setPlayerExpanded } from "@/services/playerTransition";
import IconCopy from "~icons/lucide/copy";
import IconDisc3 from "~icons/lucide/disc-3";
import IconEllipsis from "~icons/lucide/ellipsis";
import IconFilePenLine from "~icons/lucide/file-pen-line";
import IconLocateFixed from "~icons/lucide/locate-fixed";
import IconMessageCircle from "~icons/lucide/message-circle";
import IconSettings2 from "~icons/lucide/settings-2";
import IconHeartFilled from "~icons/material-symbols/favorite-rounded";
import IconHeartOutline from "~icons/material-symbols/favorite-outline-rounded";
import IconStarFilled from "~icons/material-symbols/star-rounded";
import IconStarOutline from "~icons/material-symbols/star-outline-rounded";
import IconTimer from "~icons/lucide/timer";
import IconUserRound from "~icons/lucide/user-round";

const props = withDefaults(
  defineProps<{
    track: Track | null | undefined;
    /** 无边框圆形触发器（true AM 风格） */
    ghostTrigger?: boolean;
  }>(),
  { ghostTrigger: false },
);
const emit = defineEmits<{ locate: [] }>();
const { t } = useI18n();
const media = useMediaStore();
const settings = useSettingsStore();
const status = useStatusStore();
const settingsDialog = useSettingsDialog();
const favorites = useFavorite();
const { enqueue: enqueueDownload } = useDownload();
const {
  open: pickerOpen,
  tracks: pickerTracks,
  mode: pickerMode,
  openPicker,
} = usePlaylistPicker();
const { items: trackItems, handleSelect: handleTrackAction } = useTrackMenu(toRef(props, "track"), {
  hidePlayActions: true,
  onAddToPlaylist: (track) => openPicker([track]),
  onDownload: (track, quality) => void enqueueDownload(track, { quality }),
});

const copyOpen = ref(false);
const offsetOpen = ref(false);
const downloadDialogOpen = ref(false);
const lyricOffset = computed<number | null>({
  get: () => status.lyricOffsetMs,
  set: (value) => {
    if (props.track) void window.api.nowPlaying.setLyricOffset(props.track.id, value ?? 0);
  },
});

const linkableArtists = computed(() => {
  const track = props.track;
  if (!track) return [];
  return getValidArtists(track.artists)
    .map((artist) => ({
      artist,
      target: {
        type: "artist" as const,
        source: track.source,
        serverId: track.serverId,
        id: artist.id,
        name: artist.name,
      } satisfies ResourceNavigationTarget,
    }))
    .filter(({ target }) => canNavigateToResource(target));
});

const albumTarget = computed<ResourceNavigationTarget | null>(() => {
  const track = props.track;
  if (!track?.album?.name) return null;
  const target: ResourceNavigationTarget = {
    type: "album",
    source: track.source,
    serverId: track.serverId,
    id: track.album.id,
    name: track.album.name,
  };
  return canNavigateToResource(target) ? target : null;
});

/**
 * 跳转至艺人或专辑详情页并收起全屏播放器
 * @param target - 资源导航目标
 */
const goToTarget = (target: ResourceNavigationTarget | null | undefined): void => {
  if (target && navigateToResource(target)) setPlayerExpanded(false);
};

/** 不应在主列表中重复或需要收进“更多操作”的键 */
const HANDLED_TOP_KEYS = new Set(["download", "addToPlaylist", "comments", "manageLyrics", "more"]);

const items = computed<DropdownMenuItem[]>(() => {
  const lines = media.parsedLyric;
  const liked = favorites.isLiked(props.track);
  const trackMap = new Map(trackItems.value.map((item) => [item.key, item]));

  const downloadItem = trackMap.get("download");
  const addToPlaylistItem = trackMap.get("addToPlaylist");
  const commentsItem = trackMap.get("comments");
  const manageLyricsItem = trackMap.get("manageLyrics");
  const trackMoreItem = trackMap.get("more");

  const extraMoreChildren: DropdownMenuItem[] = [];
  for (const item of trackItems.value) {
    if (HANDLED_TOP_KEYS.has(item.key) || item.show === false) continue;
    extraMoreChildren.push({ ...item, separator: false });
  }
  if (trackMoreItem?.children) {
    extraMoreChildren.push(
      ...trackMoreItem.children
        .filter((child) => child.show !== false)
        .map((child) => ({ ...child })),
    );
  }

  const moreChildren: DropdownMenuItem[] = [
    {
      key: "locateLyric",
      label: t("player.locateCurrentLyric"),
      icon: markRaw(IconLocateFixed),
      disabled: !status.showLyric || status.fullQueueOpen || lines.length === 0,
    },
    {
      key: "lyricOffset",
      label: t("player.lyricOffset.title"),
      icon: markRaw(IconTimer),
      disabled: !props.track,
    },
    ...extraMoreChildren.map((child, idx) => (idx === 0 ? { ...child, separator: true } : child)),
  ];

  const artistItem: DropdownMenuItem =
    linkableArtists.value.length > 1
      ? {
          key: "goArtist",
          label: t("player.appleMenu.goArtist"),
          icon: markRaw(IconUserRound),
          children: linkableArtists.value.map(({ artist }, index) => ({
            key: `goArtist:${index}`,
            label: artist.name,
          })),
        }
      : {
          key: "goArtist",
          label: t("player.appleMenu.goArtist"),
          icon: markRaw(IconUserRound),
          disabled: linkableArtists.value.length === 0,
        };

  return [
    ...(downloadItem
      ? [
          {
            ...downloadItem,
            label: t("player.appleMenu.downloadSong"),
            children: undefined,
            featured: true,
          },
        ]
      : []),
    {
      key: "favorite",
      label: t(liked ? "player.appleMenu.unfavorite" : "player.appleMenu.favorite"),
      icon: markRaw(
        props.ghostTrigger
          ? liked
            ? IconStarFilled
            : IconStarOutline
          : liked
            ? IconHeartFilled
            : IconHeartOutline,
      ),
      featured: true,
      show: favorites.isSupported(props.track),
    },
    ...(addToPlaylistItem ? [{ ...addToPlaylistItem, featured: true }] : []),
    artistItem,
    {
      key: "goAlbum",
      label: t("player.appleMenu.goAlbum"),
      icon: markRaw(IconDisc3),
      disabled: !albumTarget.value,
    },
    {
      key: "comments",
      label: commentsItem?.label ?? t("comments.name"),
      icon: markRaw(IconMessageCircle),
      disabled: !props.track,
    },
    {
      key: "copyLyric",
      label: t("player.appleMenu.shareLyric"),
      icon: markRaw(IconCopy),
      separator: true,
      disabled: lines.length === 0,
    },
    {
      key: "manageLyrics",
      label: manageLyricsItem?.label ?? t("songList.context.manageLyrics"),
      icon: markRaw(IconFilePenLine),
      disabled: !props.track,
    },
    {
      key: "lyricSettings",
      label: t("player.appleMenu.lyricSettings"),
      icon: markRaw(IconSettings2),
    },
    {
      key: "more",
      label: t("player.appleMenu.moreActions"),
      icon: markRaw(IconEllipsis),
      children: moreChildren,
    },
  ];
});

/**
 * 执行 AM 菜单中的歌词操作或通用歌曲操作
 * @param key - 已选菜单项
 */
const select = (key: string): void => {
  if (key.startsWith("goArtist:")) {
    const index = Number(key.slice("goArtist:".length));
    goToTarget(linkableArtists.value[index]?.target);
    return;
  }
  switch (key) {
    case "goArtist":
      goToTarget(linkableArtists.value[0]?.target);
      break;
    case "goAlbum":
      goToTarget(albumTarget.value);
      break;
    case "favorite":
      void favorites.toggle(props.track);
      break;
    case "download":
      if (!props.track) break;
      if (settings.system.download.askQualityBeforeDownload) downloadDialogOpen.value = true;
      else void enqueueDownload(props.track);
      break;
    case "copyLyric":
      copyOpen.value = true;
      break;
    case "locateLyric":
      emit("locate");
      break;
    case "lyricOffset":
      offsetOpen.value = true;
      break;
    case "lyricSettings":
      settingsDialog.show("lyric");
      break;
    default:
      void handleTrackAction(key);
  }
};
</script>

<template>
  <SDropdownMenu
    :items="items"
    action-panel
    cover
    side="top"
    align="end"
    :side-offset="8"
    @select="select"
  >
    <template #trigger>
      <SButton
        type="cover"
        :variant="ghostTrigger ? 'ghost' : 'secondary'"
        :icon-size="ghostTrigger ? 20 : 21"
        :size="32"
        circle
        :disabled="!track"
        :aria-label="t('common.more')"
      >
        <template #icon><IconLucideEllipsis /></template>
      </SButton>
    </template>
  </SDropdownMenu>
  <SDialog
    v-model:open="offsetOpen"
    :title="t('player.lyricOffset.title')"
    :description="t('player.lyricOffset.hint')"
    variant="settings"
    width="320px"
  >
    <div class="flex items-center gap-3">
      <SNumberInput
        v-model="lyricOffset"
        :min="-60000"
        :max="60000"
        :step="100"
        :shift-step="10"
        :ctrl-step="1"
        unit="ms"
        placeholder="0"
        update-on="blur"
      />
      <SButton variant="secondary" :disabled="!lyricOffset" @click="lyricOffset = 0">
        {{ t("common.reset") }}
      </SButton>
    </div>
  </SDialog>
  <DownloadQualityDialog v-model:open="downloadDialogOpen" :track="props.track" />
  <CopyLyricsDialog v-model:open="copyOpen" />
  <PlaylistPickerDialog v-model:open="pickerOpen" :mode="pickerMode" :tracks="pickerTracks" />
</template>
