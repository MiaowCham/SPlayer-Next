<script setup lang="ts">
import type { Track } from "@shared/types/player";
import type { LyricMatchCandidate, LyricSearchSong } from "@shared/types/lyrics";
import { isPlatform, PLATFORM_SHORT_NAME } from "@shared/types/platform";
import { useTrackArtwork } from "@/composables/useTrackArtwork";
import { searchLyricVersions } from "@/services/lyric/sourceSearch";

const props = defineProps<{ track: Track; candidates: LyricMatchCandidate[] }>();
const { t } = useI18n();
const open = ref(false);
const choice = useTrackArtwork(() => props.track);
const covers = shallowRef<{ label: string; cover: string; coverOriginal?: string }[]>([]);
const loading = ref(false);
watch(
  () => props.track,
  () => {
    open.value = false;
  },
);
watch([open, () => props.candidates], async ([visible], _, onCleanup) => {
  if (!visible) return;
  let valid = true;
  onCleanup(() => {
    valid = false;
  });
  covers.value = [];
  loading.value = true;
  const seen = new Set<string>();
  await Promise.allSettled(
    props.candidates.map(async (item) => {
      const origin = item.origin === "amll" ? item.platform : item.origin;
      if (!origin || (!isPlatform(origin) && origin !== "appleMusic")) return;
      const song = item.sourceTrack;
      const id = song?.id || item.extra?.id || item.extra?.hash;
      if (!id || seen.has(origin + id)) return;
      seen.add(origin + id);
      let resolved: LyricSearchSong | undefined = song;
      if (!song?.cover) {
        const keyword = [
          song?.title || props.track.title,
          song?.artists[0] || props.track.artists[0]?.name,
        ]
          .filter(Boolean)
          .join(" ");
        const page = await searchLyricVersions({ origin }, keyword, 0);
        resolved = page.items.find((entry) => entry.id === id || entry.mid === id);
      }
      const cover = resolved?.cover;
      if (!valid || !cover || covers.value.some((item) => item.cover === cover)) return;
      const label = origin === "appleMusic" ? "AM" : PLATFORM_SHORT_NAME[origin];
      covers.value = [...covers.value, { label, cover, coverOriginal: resolved?.coverOriginal }];
    }),
  );
  if (valid) loading.value = false;
});

/**
 * 保存静态封面，保留独立的动态封面偏好
 * @param item - 不传时恢复曲目默认封面
 */
const selectCover = (item?: (typeof covers.value)[number]) => {
  choice.value = { disableMotion: choice.value.disableMotion, ...item };
};
</script>

<template>
  <button
    type="button"
    class="size-12 shrink-0 cursor-pointer overflow-hidden rounded-lg border-0 bg-surface p-0 hover:opacity-80"
    :aria-label="t('lyricManager.chooseCover')"
    @click="open = true"
  >
    <SImg v-if="choice.cover || track.cover" :src="choice.cover || track.cover" class="size-full" />
    <IconLucideDisc3 v-else class="size-10 text-on-surface-variant/40" />
  </button>
  <SDialog
    v-model:open="open"
    :title="t('lyricManager.chooseCover')"
    :description="track.title"
    width="min(640px,90vw)"
  >
    <div class="flex flex-col gap-3">
      <strong>{{ t("lyricManager.dynamicCover") }}</strong>
      <div class="flex gap-2">
        <SButton
          v-for="disabled in [false, true]"
          :key="String(disabled)"
          :type="!!choice.disableMotion === disabled ? 'primary' : 'default'"
          variant="secondary"
          @click="choice = { ...choice, disableMotion: disabled }"
        >
          {{ t(disabled ? "lyricManager.coverNone" : "lyricManager.coverDefault") }}
        </SButton>
      </div>
      <strong>{{ t("lyricManager.staticCover") }}</strong>
      <div class="flex flex-wrap gap-3">
        <button
          v-for="entry in [undefined, ...covers]"
          :key="entry?.cover || 'default'"
          type="button"
          class="w-24 flex flex-col items-center gap-2 cursor-pointer rounded-lg border-solid border p-1.5 text-sm"
          :class="
            choice.cover === entry?.cover
              ? 'border-primary bg-primary/10 text-primary'
              : 'border-transparent bg-surface-panel text-on-surface'
          "
          @click="selectCover(entry)"
        >
          <SImg
            v-if="entry || track.cover"
            :src="entry?.cover || track.cover"
            class="aspect-square w-full rounded-md"
          />
          <IconLucideDisc3 v-else class="size-20" />
          {{ entry?.label || t("lyricManager.coverDefault") }}
        </button>
        <IconLucideLoaderCircle v-if="loading" class="size-5 animate-spin self-center" />
      </div>
    </div>
  </SDialog>
</template>
