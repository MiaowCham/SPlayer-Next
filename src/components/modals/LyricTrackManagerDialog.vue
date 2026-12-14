<script setup lang="ts">
import { dialog } from "@/composables/useDialog";
import LyricCoverPicker from "@/components/lyrics/LyricCoverPicker.vue";
import { clearInstrumental, isCachedInstrumental } from "@/services/lyric/instrumental";
import { useLyricTrackManagerDialog } from "@/composables/useLyricTrackManagerDialog";
import { useLyricOptimizeDialog } from "@/composables/useLyricOptimizeDialog";
import { toast } from "@/composables/useToast";
import { loadForTrack } from "@/services/lyric/loader";
import {
  getEffectiveTrackLyricPreference,
  setEffectiveTrackLyricPreference,
} from "@/services/lyric/preference";
import { useMediaStore } from "@/stores/media";
import { useSettingsStore } from "@/stores/settings";
import { DEFAULT_LYRIC_SOURCE_ORDER, type LyricSourceOrderItem } from "@/types/settings";
import * as player from "@/core/player";
import { getLyricSourceUrl } from "@/utils/format/shareUrl";
import { openExternal } from "@/utils/url";
import type { Track } from "@shared/types/player";
import type {
  LyricFormat,
  LyricMatchCandidate,
  ManagedLyricImport,
  ManagedLyricOrigin,
  LyricSearchSource,
  TrackLyricPreference,
} from "@shared/types/lyrics";
import { lyricSourceKey, lyricMatchQuality, lyricSourceOffset } from "@shared/utils/lyricSource";
import type { DropdownMenuItem } from "@/components/ui/SDropdownMenu.vue";
import { normalizeTtml } from "@shared/utils/ttml";
import { lyricFeatureTags } from "@/utils/lyric/creation";
import { parseLyric } from "@/utils/lyric/parse";

const { t, locale } = useI18n();
const lyricManager = useLyricTrackManagerDialog();
const lyricOptimize = useLyricOptimizeDialog();
const media = useMediaStore();
const settings = useSettingsStore();
const managed = ref<Awaited<ReturnType<typeof window.api.lyrics.getManaged>>>(null);
const loading = ref(false);
const matchLoading = ref(false);
const candidates = shallowRef<LyricMatchCandidate[]>([]);
const featureTags = computed(() => {
  const tags = new Map<string, string[]>();
  for (const candidate of candidates.value) {
    try {
      const lines = parseLyric(candidate, candidate.format, locale.value);
      tags.set(candidate.id, lyricFeatureTags(candidate, lines));
    } catch {
      tags.set(candidate.id, lyricFeatureTags(candidate, []));
    }
  }
  return tags;
});
const focusedCandidateId = ref<string | null>(null);
const onlineLoading = ref(false);
const isDatabase = computed(() => lyricManager.context.value === "database");
const candidateActionId = ref<string | null>(null);
const preference = ref<TrackLyricPreference>({ source: "auto" });
let refreshToken = 0;
let onlineCacheKey = "";
let sourceRequestToken = 0;
const retrievingSource = ref<ManagedLyricOrigin | null>(null);
const syncOpen = ref(false);
const syncQuery = ref("");
const syncLoading = ref(false);
const syncResults = ref<Track[]>([]);
const syncSelected = ref<Track[]>([]);
const customSearchOpen = ref(false);
const customSearchMode = ref<"auto" | "search" | "id">("search");
const searchSource = shallowRef<LyricSearchSource | null>(null);
const multiSearchOpen = ref(false);
const textImportOpen = ref(false);
const textImportFormat = ref<LyricFormat>("lrc");
const textImportFilename = ref("manual");
const textImportContent = ref("");

const textImportFormatOptions: { value: LyricFormat; label: string }[] = [
  { value: "lrc", label: "LRC" },
  { value: "ttml", label: "TTML" },
  { value: "yrc", label: "YRC" },
  { value: "qrc", label: "QRC" },
  { value: "lys", label: "LYS" },
  { value: "lrcn", label: "LRCN" },
  { value: "srt", label: "SRT" },
  { value: "ass", label: "ASS" },
];

const artistNames = computed(() =>
  lyricManager.track.value?.artists.map((artist) => artist.name).join(" / "),
);

const currentTrack = (): Track | null =>
  lyricManager.track.value ? (toRaw(lyricManager.track.value) as Track) : null;

/**
 * 刷新当前曲目的歌词版本，切换曲目后忽略旧请求
 * @param scanDirectory - 是否先扫描手动歌词目录
 */
const refresh = async (scanDirectory = true): Promise<void> => {
  const token = ++refreshToken;
  sourceRequestToken++;
  retrievingSource.value = null;
  const track = currentTrack();
  if (!track) {
    managed.value = null;
    candidates.value = [];
    matchLoading.value = false;
    onlineLoading.value = false;
    return;
  }
  matchLoading.value = true;
  try {
    if (scanDirectory) await window.api.lyrics.refreshManaged(track);
    // 先显示本地/managed 候选（快），避免等在线搜索完成后才出列表
    const [nextManaged, localCandidates, nextPreference] = await Promise.all([
      window.api.lyrics.getManaged(track),
      window.api.lyrics.getTrackCandidatesLocal(track),
      getEffectiveTrackLyricPreference(track),
    ]);
    if (token !== refreshToken || !lyricManager.open.value) return;
    managed.value = nextManaged;
    preference.value = nextPreference;
    const key = JSON.stringify([
      track.source,
      track.serverId,
      track.serverRevision,
      track.id,
      track.extId,
      track.title,
      track.artists.map((artist) => artist.name),
      track.duration,
      nextPreference.search,
    ]);
    const previous = new Map(candidates.value.map((candidate) => [candidate.id, candidate]));
    const local = localCandidates.map((candidate) => {
      const old = previous.get(candidate.id);
      return old &&
        (!candidate.sourceTrack ||
          JSON.stringify(old.sourceTrack) === JSON.stringify(candidate.sourceTrack)) &&
        old.format === candidate.format &&
        old.content === candidate.content &&
        old.translation === candidate.translation &&
        old.translationFormat === candidate.translationFormat &&
        old.romaji === candidate.romaji &&
        old.romajiFormat === candidate.romajiFormat &&
        old.active === candidate.active &&
        old.filename === candidate.filename &&
        old.importedAt === candidate.importedAt
        ? old
        : candidate;
    });
    const remote =
      onlineCacheKey === key
        ? candidates.value.filter(
            (candidate) =>
              !candidate.local &&
              !local.some((item) => item.id === candidate.id) &&
              (candidate.origin === "appleMusic" ||
                !local.some(
                  (item) => item.origin === candidate.origin && item.content === candidate.content,
                )),
          )
        : [];
    candidates.value = [...local, ...remote];
    matchLoading.value = false;
    if (key === onlineCacheKey) return;
    onlineLoading.value = true;
    // 异步补全在线候选（平台/AM），完成后再叠加到列表
    const fullCandidates = await window.api.lyrics.getTrackCandidates(track);
    if (token !== refreshToken || !lyricManager.open.value) return;
    candidates.value = fullCandidates;
    onlineCacheKey = key;
  } catch {
    if (token === refreshToken) toast.error(t("lyricManager.refreshFailed"));
  } finally {
    if (token === refreshToken) {
      matchLoading.value = false;
      onlineLoading.value = false;
    }
  }
};

/**
 * 只补取用户指定的来源，并保留其他来源及当前焦点
 * @param origin - 要获取的来源
 */
const retrieveSource = async (origin: ManagedLyricOrigin): Promise<void> => {
  const track = currentTrack();
  if (!track || onlineLoading.value || retrievingSource.value) return;
  const token = ++sourceRequestToken;
  const refresh = refreshToken;
  retrievingSource.value = origin;
  try {
    const next = await window.api.lyrics.getTrackSourceCandidates(track, origin);
    if (token !== sourceRequestToken || refresh !== refreshToken || !lyricManager.open.value)
      return;
    candidates.value = [
      ...candidates.value.filter((candidate) => candidate.local || candidate.origin !== origin),
      ...next.filter(
        (candidate) =>
          candidate.origin === "appleMusic" ||
          !candidates.value.some(
            (local) =>
              local.local &&
              local.origin === candidate.origin &&
              local.content === candidate.content,
          ),
      ),
    ];
  } catch {
    if (token === sourceRequestToken) toast.error(t("lyricManager.refreshFailed"));
  } finally {
    if (token === sourceRequestToken) retrievingSource.value = null;
  }
};

/** 确认仅影响智能选择优先级，固定版本单独分组 */
const isConfirmed = (candidate: LyricMatchCandidate): boolean =>
  preference.value.confirmed?.includes(candidate.id) ?? false;

/** 判断候选是否为用户显式锁定的来源。 */
const isCandidateExplicitlySelected = (candidate: LyricMatchCandidate): boolean => {
  const selected = preference.value;
  if (selected.instrumental) return false;
  if (selected.pinned) return selected.pinned === candidate.id;
  // 旧版只有带 UUID 的本地选择能精确定位版本，全局来源偏好不视为固定
  return selected.source === "local" && candidate.local && selected.versionId === candidate.id;
};

const instrumental = computed(() => {
  const track = currentTrack();
  const selected = preference.value;
  return (
    selected.instrumental ??
    Boolean(
      track &&
      selected.source === "auto" &&
      !selected.pinned &&
      !selected.confirmed?.length &&
      !(isCurrentTrack.value && media.activeLyric) &&
      isCachedInstrumental(track),
    )
  );
});
const smartSelection = computed(
  () => preference.value.source === "auto" && !preference.value.pinned && !instrumental.value,
);
/** Apple Music 只展示已取得并含正文的 TTML，避免失败状态成为可选来源。 */
const visibleCandidates = computed(() => {
  const filtered = candidates.value.filter(
    (candidate) =>
      candidate.origin !== "appleMusic" ||
      ((candidate.local || candidate.status === "available") && !!candidate.content.trim()),
  );
  // 按歌词来源排序顺序（lyricSourceOrder）展示候选，便于用户按来源优先级挑选。
  const sourceOrder = settings.lyric.lyricSourceOrder ?? DEFAULT_LYRIC_SOURCE_ORDER;
  const indexOf = (candidate: LyricMatchCandidate): number => {
    // 候选 origin 映射到来源排序项；本地/manual origin 未在排序项时按 localTtml 处理
    const item: LyricSourceOrderItem =
      candidate.origin === "manual" ? "localTtml" : candidate.origin;
    const idx = sourceOrder.indexOf(item);
    return idx === -1 ? sourceOrder.length : idx;
  };
  return [...filtered].sort((a, b) => indexOf(a) - indexOf(b));
});
const focusedCandidate = computed(
  () =>
    visibleCandidates.value.find((candidate) => candidate.id === focusedCandidateId.value) ??
    usedCandidate.value ??
    visibleCandidates.value[0] ??
    null,
);
const candidateGroups = computed(() => {
  const pinned: LyricMatchCandidate[] = [];
  const confirmed: LyricMatchCandidate[] = [];
  const local: LyricMatchCandidate[] = [];
  const online: LyricMatchCandidate[] = [];
  for (const candidate of visibleCandidates.value) {
    if (isCandidateExplicitlySelected(candidate)) pinned.push(candidate);
    else if (isConfirmed(candidate)) confirmed.push(candidate);
    else if (candidate.local) local.push(candidate);
    else online.push(candidate);
  }
  return [
    { name: t("lyricManager.pinVersion"), items: pinned },
    { name: t("lyricManager.confirmedVersions"), items: confirmed },
    { name: t("lyricManager.localVersion"), items: local },
    { name: t("lyricManager.onlineAndCached"), items: online },
  ];
});
const missingSources = computed(() =>
  (settings.lyric.lyricSourceOrder ?? DEFAULT_LYRIC_SOURCE_ORDER).filter(
    (origin) => !visibleCandidates.value.some((candidate) => candidate.origin === origin),
  ),
);

const isCurrentTrack = computed(() => {
  const track = lyricManager.track.value;
  return !!track && media.track?.source === track.source && media.track.id === track.id;
});

/** 仅从数据库或右键菜单打开时显示快捷播放入口。 */
const showPlayShortcut = computed(() => lyricManager.context.value !== "player");

/** 立即播放正在管理的歌曲。 */
const playManagedTrack = (): void => {
  const track = currentTrack();
  if (track) void player.playNow(track);
};

/** 将运行时实际歌词映射回匹配候选，仅用于展示智能选择结果。 */
const usedCandidate = computed((): LyricMatchCandidate | null => {
  if (instrumental.value) return null;
  const active = media.activeLyric;
  const content = media.lyricContent?.content;
  if (isCurrentTrack.value) {
    if (active && content) {
      // 优先按实际版本身份匹配，避免同源同正文但翻译或分词不同的候选抢占标记
      const actualId = active.versionId ?? preference.value.pinned;
      const actual = visibleCandidates.value.find(
        (item) => item.id === actualId && item.content === content && item.format === active.format,
      );
      if (actual) return actual;
      const exact = visibleCandidates.value.find((candidate) => {
        if (candidate.content !== content || candidate.format !== active.format) return false;
        if (active.source === "managed") {
          return candidate.local && candidate.id === (active.versionId ?? managed.value?.versionId);
        }
        if (active.source === "online") {
          if (candidate.local) return false;
          if (active.provider === "appleMusic") return candidate.origin === "appleMusic";
          if (active.provider === "amll") {
            return candidate.origin === "amll" && candidate.platform === active.platform;
          }
          return candidate.origin === active.platform;
        }
        return candidate.origin === "localTtml";
      });
      if (exact) return exact;
    }
    return null;
  }
  if (smartSelection.value) {
    return (
      visibleCandidates.value.find(isConfirmed) ??
      visibleCandidates.value.find((candidate) => candidate.local && candidate.active) ??
      null
    );
  }
  return visibleCandidates.value.find(isCandidateExplicitlySelected) ?? null;
});

const isCandidateSmartSelected = (candidate: LyricMatchCandidate): boolean =>
  smartSelection.value && usedCandidate.value?.id === candidate.id;

const isCandidateVisuallySelected = (candidate: LyricMatchCandidate): boolean =>
  isCandidateExplicitlySelected(candidate) || isCandidateSmartSelected(candidate);

/**
 * 根据来源的实际元数据生成匹配标签
 * @param candidate - 当前来源版本
 * @returns 匹配等级
 */
const candidateQuality = (candidate: LyricMatchCandidate) => {
  const track = currentTrack();
  return track ? lyricMatchQuality(track, candidate.sourceTrack) : "unknown";
};

const candidateSourceLabel = (candidate: LyricMatchCandidate): string => {
  const base = t(`lyricManager.matchSource.${candidate.origin}`);
  if (candidate.origin !== "amll" || !candidate.platform) return base;
  return `${base} · ${t(`lyricManager.matchSource.${candidate.platform}`)}`;
};

/** 候选来源平台的原链接（用于"来源"按钮跳转）。 */
const candidateSourceUrl = (candidate: LyricMatchCandidate): string | null =>
  getLyricSourceUrl(candidate.origin, candidate.extra, currentTrack());

/** 打开候选来源平台的原始页面。 */
const openCandidateSourceUrl = (candidate: LyricMatchCandidate): void => {
  const url = candidateSourceUrl(candidate);
  if (url) void openExternal(url);
};

/** 打开歌词优化（编辑）弹窗。 */
const openOptimize = (candidate: LyricMatchCandidate): void => {
  const track = currentTrack();
  if (!track) return;
  lyricOptimize.show(track, candidate);
};

const currentLyricDescription = computed(() => {
  if (instrumental.value) return t("lyricManager.instrumental");
  const candidate = usedCandidate.value;
  if (candidate) {
    return `${candidateSourceLabel(candidate)} · ${candidate.filename} · ${candidate.format.toUpperCase()}`;
  }
  if (!isCurrentTrack.value || !media.activeLyric) return t("lyricManager.currentLyricUnavailable");
  const active = media.activeLyric;
  const source =
    active.provider === "amll"
      ? t("lyricManager.activeSource.amll")
      : active.provider === "localTtml"
        ? t("lyricManager.matchSource.localTtml")
        : active.provider === "appleMusic"
          ? t("lyricManager.activeSource.appleMusic")
          : active.source === "online" && active.platform
            ? t(`lyricManager.matchSource.${active.platform}`)
            : t(`lyricManager.activeSource.${active.source}`);
  return `${source} · ${active.format.toUpperCase()}`;
});

/**
 * 保存版本确认、固定或纯音乐状态，仅重新解析当前正在播放的曲目
 * @param action - 目标操作
 * @param candidate - 版本操作对应的候选
 */
const changeSelection = async (
  action: "confirm" | "unconfirm" | "pin" | "unpin" | "instrumental",
  candidate?: LyricMatchCandidate,
): Promise<void> => {
  const track = currentTrack();
  if (!track || candidateActionId.value) return;
  const previous = toRaw(preference.value);
  const confirmed = new Set(previous.confirmed);
  const versions = new Map(previous.confirmedVersions?.map((item) => [item.id, item]));
  if (previous.pinned) confirmed.add(previous.pinned);
  if (candidate) {
    if (action === "unconfirm") {
      confirmed.delete(candidate.id);
      versions.delete(candidate.id);
    } else {
      confirmed.add(candidate.id);
      if (!candidate.local) versions.set(candidate.id, toRaw(candidate));
    }
  }
  const next: TrackLyricPreference = {
    source: "auto",
    search: previous.search,
    confirmed: [...confirmed],
    confirmedVersions: [...versions.values()],
  };
  if (action === "confirm" || action === "unconfirm") {
    next.pinned = previous.pinned ?? (previous.source === "local" ? previous.versionId : undefined);
  }
  if (action === "pin" && candidate) next.pinned = candidate.id;
  if (action === "instrumental") next.instrumental = !instrumental.value;
  if (!next.instrumental) clearInstrumental(track);
  candidateActionId.value = candidate?.id ?? "instrumental";
  try {
    await setEffectiveTrackLyricPreference(track, next);
    if (currentTrack()?.source === track.source && currentTrack()?.id === track.id) {
      preference.value = next;
      if (candidate) focusedCandidateId.value = candidate.id;
    }
    if (media.track?.source === track.source && media.track.id === track.id) {
      await loadForTrack(media.detail);
    }
  } catch {
    toast.error(t("lyricManager.selectFailed"));
  } finally {
    candidateActionId.value = null;
  }
};

/**
 * 打开仅针对当前来源的版本搜索或 ID 导入
 * @param mode - 自动替换、手动选择或 ID 导入
 */
const openCustomSearch = (mode: "auto" | "search" | "id"): void => {
  if (customSearchOpen.value) return;
  const candidate = focusedCandidate.value;
  if (!candidate || candidate.origin === "manual") return;
  searchSource.value = { origin: candidate.origin, platform: candidate.platform };
  customSearchMode.value = mode;
  customSearchOpen.value = true;
};

/**
 * 合并并确认保存的单来源版本，保留同来源的已确认版本
 * @param track - 本次搜索所属的原曲目
 * @param candidate - 已保存的精确版本
 */
const applySourceVersion = async (track: Track, candidate: LyricMatchCandidate): Promise<void> => {
  if (
    !lyricManager.open.value ||
    currentTrack()?.source !== track.source ||
    currentTrack()?.id !== track.id
  )
    return;
  candidates.value = [
    ...candidates.value.filter(
      (item) =>
        item.id !== candidate.id &&
        (item.local || isConfirmed(item) || lyricSourceKey(item) !== lyricSourceKey(candidate)),
    ),
    candidate,
  ];
  focusedCandidateId.value = candidate.id;
  if (isCandidateExplicitlySelected(candidate)) await refreshCurrentLyric();
  else await changeSelection("confirm", candidate);
};

/**
 * 重新获取所选版本，失败时保留旧正文且不改变来源选择
 * @param candidate - 当前版本
 */
const refetchCandidate = async (candidate: LyricMatchCandidate): Promise<void> => {
  const track = currentTrack();
  if (!track || candidateActionId.value) return;
  const wasInUse = usedCandidate.value?.id === candidate.id;
  const token = ++refreshToken;
  candidateActionId.value = candidate.id;
  onlineLoading.value = false;
  matchLoading.value = false;
  try {
    const refreshed = await window.api.lyrics.refetchCandidate(track, toRaw(candidate));
    if (token !== refreshToken || !lyricManager.open.value) return;
    if (!refreshed) {
      toast.error(t("lyricManager.refetchFailed"));
      return;
    }
    // 重新下载可能得到不同内容，保留用户确认过的旧版，避免固定状态指向新正文
    candidates.value = [
      ...candidates.value.filter(
        (item) => item.id !== refreshed.id && (item.id !== candidate.id || isConfirmed(item)),
      ),
      refreshed,
    ];
    focusedCandidateId.value = refreshed.id;
    toast.success(t("lyricManager.refetched"));
    if (wasInUse && media.track?.source === track.source && media.track.id === track.id) {
      await loadForTrack(media.detail);
    }
  } catch {
    if (token === refreshToken) toast.error(t("lyricManager.refetchFailed"));
  } finally {
    if (
      currentTrack()?.source === track.source &&
      currentTrack()?.id === track.id &&
      candidateActionId.value === candidate.id
    )
      candidateActionId.value = null;
  }
};

/**
 * 删除未被实际使用的版本，在线来源只清理缓存，不立即重新抓取
 * @param candidate - 待删除的本地或在线版本
 */
const deleteCandidate = async (candidate: LyricMatchCandidate): Promise<void> => {
  const track = currentTrack();
  if (!track || candidateActionId.value || (!candidate.local && candidate.origin === "localTtml"))
    return;
  if (usedCandidate.value?.id === candidate.id || isCandidateExplicitlySelected(candidate)) {
    toast.error(t("lyricManager.inUseDeleteHint"));
    return;
  }
  const confirmed = await dialog.confirm({
    title: t("lyricManager.deleteVersionTitle"),
    content: t(
      candidate.local
        ? "lyricManager.deleteVersionDescription"
        : "lyricManager.deleteCachedVersionDescription",
      { filename: candidate.filename },
    ),
    type: "error",
  });
  if (
    !confirmed ||
    currentTrack()?.source !== track.source ||
    currentTrack()?.id !== track.id ||
    usedCandidate.value?.id === candidate.id
  )
    return;
  const token = ++refreshToken;
  candidateActionId.value = candidate.id;
  onlineLoading.value = false;
  matchLoading.value = false;
  try {
    const deleted = candidate.local
      ? await window.api.lyrics.deleteManagedVersion(track, candidate.id)
      : await window.api.lyrics.deleteCandidate(track, toRaw(candidate));
    if (token !== refreshToken || !lyricManager.open.value) return;
    if (!deleted) {
      toast.error(t("lyricManager.deleteVersionFailed"));
      return;
    }
    if (isConfirmed(candidate)) {
      const previous = toRaw(preference.value);
      const next = {
        ...previous,
        confirmed: previous.confirmed?.filter((id) => id !== candidate.id),
        confirmedVersions: previous.confirmedVersions?.filter((item) => item.id !== candidate.id),
      };
      await setEffectiveTrackLyricPreference(track, next);
      if (token !== refreshToken) return;
      preference.value = next;
    }
    candidates.value = candidates.value.filter((item) => item.id !== candidate.id);
    if (focusedCandidateId.value === candidate.id) focusedCandidateId.value = null;
  } catch {
    if (token === refreshToken) toast.error(t("lyricManager.deleteVersionFailed"));
  } finally {
    if (
      currentTrack()?.source === track.source &&
      currentTrack()?.id === track.id &&
      candidateActionId.value === candidate.id
    )
      candidateActionId.value = null;
  }
};

const trackKey = (track: Track): string => `${track.source}:${track.id}`;

const toggleSyncTarget = (track: Track, checked: boolean): void => {
  const key = trackKey(track);
  syncSelected.value = checked
    ? [...syncSelected.value.filter((item) => trackKey(item) !== key), track]
    : syncSelected.value.filter((item) => trackKey(item) !== key);
};

const searchSyncTargets = async (): Promise<void> => {
  const source = currentTrack();
  if (!source || !syncQuery.value.trim()) return;
  syncLoading.value = true;
  try {
    const [localTracks, onlineTracks] = await Promise.all([
      window.api.lyrics.searchTracks(syncQuery.value),
      window.api.lyrics.searchOnlineTracks(syncQuery.value),
    ]);
    syncResults.value = [...localTracks, ...onlineTracks].filter(
      (track) => trackKey(track) !== trackKey(source),
    );
  } finally {
    syncLoading.value = false;
  }
};

const applyToTargets = async (): Promise<void> => {
  const source = currentTrack();
  if (!source || syncSelected.value.length === 0) return;
  syncLoading.value = true;
  try {
    // Electron IPC 无法克隆 Vue 响应式代理；同步目标来自响应式搜索列表，传输前需还原。
    const targets = syncSelected.value.map((track) => toRaw(track) as Track);
    const applied = await window.api.lyrics.copyManaged(source, targets);
    if (applied === 0) {
      toast.error(t("lyricManager.syncFailed"));
      return;
    }
    syncOpen.value = false;
    syncSelected.value = [];
  } catch (error) {
    console.error("[lyricManager] 同步手动歌词 IPC 调用失败:", error);
    toast.error(t("lyricManager.syncFailed"));
  } finally {
    syncLoading.value = false;
  }
};

/** 重新扫描目录；若管理当前播放曲目，则同时重新解析歌词。 */
const refreshCurrentLyric = async (): Promise<void> => {
  const track = currentTrack();
  if (!track) return;
  clearInstrumental(track);
  await window.api.lyrics.refreshManaged(track);
  if (media.track?.source === track.source && media.track.id === track.id) {
    await loadForTrack(media.detail);
  }
  await refresh(false);
};

/** 在文件管理器中打开当前歌曲的手动歌词目录。 */
const openTrackLyricDirectory = async (): Promise<void> => {
  const track = currentTrack();
  if (!track) return;
  await window.api.lyrics.openManagedTrackDir(track);
};

/**
 * 写入本地手动歌词版本并处理 TTML 警告与同名冲突
 * @param track - 目标曲目
 * @param lyric - 待写入的歌词载荷
 * @returns 是否成功写入
 */
const saveManagedImport = async (track: Track, lyric: ManagedLyricImport): Promise<boolean> => {
  loading.value = true;
  try {
    if (lyric.format === "ttml" || lyric.format === "ttmlLine") {
      const { missingExplicitSpaces } = normalizeTtml(lyric.content);
      if (missingExplicitSpaces) {
        const proceed = await dialog.confirm({
          title: t("lyricManager.formattedTtmlWarningTitle"),
          content: t("lyricManager.formattedTtmlWarningDescription"),
          type: "warning",
        });
        if (!proceed) return false;
      }
    }
    const result = await window.api.lyrics.setManaged(track, lyric);
    if (result.status === "conflict") {
      const overwrite = await dialog.confirm({
        title: t("lyricManager.overwriteTitle"),
        content: t("lyricManager.overwriteDescription", { filename: result.filename }),
        type: "warning",
      });
      if (!overwrite) return false;
      await window.api.lyrics.setManaged(track, lyric, true);
    }
    await refreshCurrentLyric();
    return true;
  } catch {
    toast.error(t("lyricManager.importFailed"));
    return false;
  } finally {
    loading.value = false;
  }
};

/** 从文件选择器导入本地歌词文件 */
const importLyric = async (): Promise<void> => {
  const track = currentTrack();
  if (!track) return;
  const lyric = await window.api.lyrics.pickManagedFile();
  if (!lyric) return;
  await saveManagedImport(track, lyric);
};

/** 将用户粘贴的文本保存为手动歌词版本 */
const importFromText = async (): Promise<void> => {
  const track = currentTrack();
  if (!track || loading.value) return;
  const content = textImportContent.value.trim();
  if (!content) {
    toast.warning(t("lyricManager.textImportEmpty"));
    return;
  }
  const format = textImportFormat.value;
  const baseName = textImportFilename.value.trim() || "manual";
  const ext = `.${format}`;
  const filename = baseName.toLowerCase().endsWith(ext) ? baseName : `${baseName}${ext}`;
  const ok = await saveManagedImport(track, {
    content: textImportContent.value,
    format,
    filename,
  });
  if (ok) {
    textImportOpen.value = false;
    textImportContent.value = "";
  }
};

const migratingLegacyLrcn = ref(false);
const narrowTracks = useMediaQuery("(max-width: 1023px)");
const tracksOpen = ref(false);
const legacyFailures = ref<{ file: string; reason: string }[]>([]);
const legacyFailuresOpen = ref(false);

/**
 * 只转换当前选中的本地旧版本
 * @param candidate - 目标版本
 */
const convertCandidate = async (candidate: LyricMatchCandidate): Promise<void> => {
  if (!candidate.local || !candidate.id || migratingLegacyLrcn.value || candidateActionId.value)
    return;
  migratingLegacyLrcn.value = true;
  candidateActionId.value = candidate.id;
  try {
    const result = await window.api.lyrics.migrateLegacyLrcn(candidate.id);
    if (result.migrated || result.failed)
      localStorage.setItem("lyricManager.lrcnConversionAttempted", "1");
    if (result.failures?.length) {
      legacyFailures.value = result.failures;
      legacyFailuresOpen.value = true;
    } else if (!result.migrated) toast.error(t("lyricManager.legacyFailed"));
    if (lyricManager.open.value) await refresh(false);
  } catch {
    toast.error(t("lyricManager.legacyFailed"));
  } finally {
    candidateActionId.value = null;
    migratingLegacyLrcn.value = false;
  }
};

/**
 * 扫描已登记的旧版歌词并在用户确认后转换
 * @param manual - 是否由扳手手动触发
 */
const scanAndConvertLegacy = async (manual = false): Promise<void> => {
  if (migratingLegacyLrcn.value || !window.api.lyrics.scanLegacyLrcn) return;
  migratingLegacyLrcn.value = true;
  try {
    const count = await window.api.lyrics.scanLegacyLrcn();
    if (!lyricManager.open.value) return;
    if (!count) {
      if (manual) toast.info(t("lyricManager.legacyNone"));
      return;
    }
    const confirmed = await dialog.confirm({
      title: t("lyricManager.legacyTitle"),
      content: t("lyricManager.legacyPrompt", { count }),
      confirmText: t("lyricManager.legacyConvert"),
      cancelText: t("lyricManager.legacyLater"),
      type: "info",
    });
    if (!confirmed || !lyricManager.open.value) return;
    localStorage.setItem("lyricManager.lrcnConversionAttempted", "1");
    const { migrated, failed, failures } = await window.api.lyrics.migrateLegacyLrcn();
    if (migrated && lyricManager.open.value) void refresh(false);
    if (failures?.length) {
      legacyFailures.value = failures;
      legacyFailuresOpen.value = true;
    } else {
      toast.info(t("lyricManager.legacyResult", { migrated, failed }));
    }
  } catch (error) {
    console.warn("[lyrics] LRCN 扫描或转换失败", error);
    if (manual) toast.error(t("lyricManager.legacyFailed"));
  } finally {
    migratingLegacyLrcn.value = false;
  }
};

watch(lyricManager.open, (open) => {
  if (!open) tracksOpen.value = false;
  else if (!localStorage.getItem("lyricManager.lrcnConversionAttempted"))
    void scanAndConvertLegacy();
});

watch(
  () => ({
    open: lyricManager.open.value,
    trackKey: lyricManager.track.value
      ? `${lyricManager.track.value.source}:${lyricManager.track.value.id}`
      : "",
  }),
  ({ open }) => {
    if (open) {
      candidateActionId.value = null;
      focusedCandidateId.value = null;
      managed.value = null;
      candidates.value = [];
      onlineCacheKey = "";
      retrievingSource.value = null;
      sourceRequestToken++;
      preference.value = { source: "auto" };
      syncOpen.value = false;
      syncQuery.value = "";
      syncResults.value = [];
      syncSelected.value = [];
      customSearchOpen.value = false;
      multiSearchOpen.value = false;
      textImportOpen.value = false;
      textImportContent.value = "";
      textImportFilename.value = "manual";
      void refresh();
      return;
    }
    refreshToken++;
    onlineLoading.value = false;
    focusedCandidateId.value = null;
    matchLoading.value = false;
    managed.value = null;
    candidates.value = [];
    onlineCacheKey = "";
    retrievingSource.value = null;
    sourceRequestToken++;
    preference.value = { source: "auto" };
    candidateActionId.value = null;
    syncOpen.value = false;
    syncQuery.value = "";
    syncLoading.value = false;
    syncResults.value = [];
    syncSelected.value = [];
    customSearchOpen.value = false;
    multiSearchOpen.value = false;
    textImportOpen.value = false;
    textImportContent.value = "";
  },
);

const importMenuItems = computed<DropdownMenuItem[]>(() => [
  { key: "search", label: t("lyricManager.importSearch") },
  { key: "text", label: t("lyricManager.importText") },
  { key: "file", label: t("lyricManager.importFile") },
]);

/**
 * 执行导入菜单动作
 * @param key - 导入方式键名
 */
const onImportMenuSelect = (key: string): void => {
  if (key === "search") multiSearchOpen.value = true;
  else if (key === "text") {
    textImportFormat.value = "lrc";
    textImportFilename.value = "manual";
    textImportContent.value = "";
    textImportOpen.value = true;
  } else if (key === "file") void importLyric();
};

const moreMenuItems = computed<DropdownMenuItem[]>(() => [
  { key: "openDirectory", label: t("lyricManager.openDirectory") },
  { key: "refresh", label: t("lyricManager.refreshLyric") },
  { key: "sync", label: t("lyricManager.syncToTracks"), show: !!managed.value },
]);

/**
 * 处理歌曲歌词的更多操作菜单
 * @param key - 菜单项键名
 */
const onMoreMenuSelect = (key: string): void => {
  if (key === "openDirectory") void openTrackLyricDirectory();
  else if (key === "refresh") void refreshCurrentLyric();
  else if (key === "sync") syncOpen.value = true;
};
</script>

<template>
  <SDialog
    :open="lyricManager.open.value"
    :title="t(isDatabase ? 'lyricManager.databaseTitle' : 'lyricManager.trackTitle')"
    :description="isDatabase ? t('lyricManager.databaseDescription') : undefined"
    title-tag="Beta"
    variant="settings"
    :width="isDatabase ? 'min(1480px,96vw)' : 'min(1100px,94vw)'"
    height="min(850px,88vh)"
    :content-style="{
      padding: '0 16px 16px',
      display: 'flex',
      flexDirection: 'column',
      overflow: 'hidden',
    }"
    destroy-on-close
    @update:open="lyricManager.setOpen"
  >
    <template v-if="isDatabase" #title-actions>
      <SButton
        v-if="narrowTracks"
        circle
        variant="ghost"
        size="small"
        :aria-label="t('lyricManager.tracks')"
        :aria-expanded="tracksOpen"
        @click="tracksOpen = !tracksOpen"
      >
        <template #icon><IconLucidePanelLeft /></template>
      </SButton>
    </template>
    <template v-if="isDatabase" #close-actions>
      <SButton
        circle
        variant="ghost"
        size="small"
        :loading="migratingLegacyLrcn"
        :title="t('lyricManager.legacyTitle')"
        :aria-label="t('lyricManager.legacyTitle')"
        @click="scanAndConvertLegacy(true)"
      >
        <template #icon><IconLucideWrench /></template>
      </SButton>
    </template>
    <button
      v-if="isDatabase && narrowTracks && tracksOpen"
      type="button"
      class="absolute inset-x-0 bottom-0 top-17 z-10 border-0 bg-black/40"
      :aria-label="t('common.close')"
      @click="tracksOpen = false"
    />
    <div
      class="grid min-h-0 flex-1 grid-cols-1 auto-rows-[minmax(560px,auto)] gap-3 overflow-y-auto"
      :class="
        isDatabase
          ? 'sm:grid-cols-[minmax(220px,0.8fr)_minmax(0,1.2fr)] sm:auto-rows-auto sm:overflow-y-visible lg:grid-cols-[minmax(230px,0.8fr)_minmax(250px,0.9fr)_minmax(0,1.4fr)] lg:grid-rows-1'
          : 'sm:grid-cols-[minmax(240px,0.85fr)_minmax(0,1.4fr)] sm:auto-rows-auto sm:overflow-y-visible'
      "
    >
      <Transition
        enter-active-class="transition-transform duration-200 ease-out motion-reduce:transition-none"
        leave-active-class="transition-transform duration-150 ease-in motion-reduce:transition-none"
        enter-from-class="-translate-x-full"
        leave-to-class="-translate-x-full"
      >
        <LyricManagerTracks
          v-if="isDatabase"
          v-show="!narrowTracks || tracksOpen"
          :class="
            narrowTracks ? 'absolute bottom-3 left-3 top-18 z-20 w-[min(330px,85%)] shadow-xl' : ''
          "
          :selected="lyricManager.track.value"
          @select="
            tracksOpen = false;
            lyricManager.show($event, 'database');
          "
        />
      </Transition>
      <section
        class="flex min-h-0 min-w-0 flex-col gap-3 rounded-xl border border-solid border-outline-variant/15 bg-surface-panel p-3"
      >
        <div
          v-if="lyricManager.track.value"
          class="flex shrink-0 items-center gap-3 border-x-0 border-t-0 border-b border-solid border-outline-variant/15 pb-3"
        >
          <LyricCoverPicker :track="lyricManager.track.value" :candidates="visibleCandidates" />
          <div class="min-w-0 flex-1">
            <div class="truncate font-semibold">{{ lyricManager.track.value.title }}</div>
            <div class="mt-1 truncate text-xs text-on-surface-variant/65">{{ artistNames }}</div>
          </div>
          <SButton
            v-if="showPlayShortcut"
            variant="ghost"
            circle
            :title="t('songList.context.play')"
            @click="playManagedTrack"
          >
            <template #icon><IconLucidePlay /></template>
          </SButton>
        </div>
        <div class="flex shrink-0 items-center justify-between gap-2">
          <h3 class="m-0 text-base font-semibold">{{ t("lyricManager.sources") }}</h3>
          <SButton
            variant="ghost"
            circle
            size="small"
            :loading="matchLoading || onlineLoading"
            :title="t('lyricManager.refreshLyric')"
            :disabled="!lyricManager.track.value"
            @click="refresh(false)"
          >
            <template #icon><IconLucideRefreshCw /></template>
          </SButton>
        </div>
        <div class="min-h-0 flex-1 overflow-y-auto pr-1.5 [scrollbar-gutter:stable]">
          <div v-for="group in candidateGroups" :key="group.name">
            <template v-if="group.items.length">
              <div class="mb-2 mt-2 flex justify-between px-1 text-xs text-on-surface-variant/60">
                <span>{{ group.name }}</span>
                <span>{{ t("lyricManager.versionCount", { count: group.items.length }) }}</span>
              </div>
              <button
                v-for="candidate in group.items"
                :key="candidate.id"
                type="button"
                class="mb-2 w-full cursor-pointer rounded-xl border border-solid p-3 text-left transition-colors"
                :class="
                  focusedCandidate?.id === candidate.id
                    ? 'border-primary/50 bg-primary/8'
                    : isCandidateVisuallySelected(candidate)
                      ? 'border-primary/25 bg-surface'
                      : 'border-outline-variant/15 bg-transparent hover:bg-on-surface/5'
                "
                @click="focusedCandidateId = candidate.id"
                @contextmenu.prevent="candidate.local && deleteCandidate(candidate)"
              >
                <div class="flex items-center justify-between gap-2">
                  <span class="truncate text-sm font-semibold text-on-surface">
                    {{ candidateSourceLabel(candidate) }}
                  </span>
                  <STag v-if="usedCandidate?.id === candidate.id" type="primary" size="tiny">
                    {{ t("lyricManager.inUse") }}
                  </STag>
                  <STag v-else-if="isCandidateSmartSelected(candidate)" size="tiny">
                    {{ t("lyricManager.smartSelected") }}
                  </STag>
                </div>
                <div class="my-2 truncate text-xs text-on-surface-variant/65">
                  {{ candidate.filename }}
                </div>
                <div class="flex flex-wrap gap-1">
                  <STag
                    size="tiny"
                    :type="candidateQuality(candidate) === 'perfect' ? 'success' : 'default'"
                  >
                    {{ t("lyricManager.matchQuality." + candidateQuality(candidate)) }}
                  </STag>
                  <STag size="tiny">
                    {{ t("lyricManager.sourceOffset", { value: lyricSourceOffset(candidate) }) }}
                  </STag>
                  <STag size="tiny">{{ candidate.format.toUpperCase() }}</STag>
                  <STag
                    v-for="tag in featureTags.get(candidate.id)"
                    :key="tag"
                    type="primary"
                    size="tiny"
                  >
                    {{ t("lyricManager." + tag) }}
                  </STag>
                </div>
              </button>
            </template>
          </div>
          <div v-if="lyricManager.track.value && missingSources.length" class="mt-3">
            <div class="mb-2 text-xs text-on-surface-variant/60">
              {{ t("lyricManager.notRetrieved") }}
            </div>
            <div
              v-for="origin in missingSources"
              :key="origin"
              class="mb-2 flex items-center justify-between gap-2 rounded-xl border border-solid border-outline-variant/15 px-3 py-3"
            >
              <span class="text-sm text-on-surface-variant/70">
                {{ t(`lyricManager.matchSource.${origin}`) }}
              </span>
              <SButton
                variant="ghost"
                size="small"
                :loading="retrievingSource === origin"
                :disabled="
                  onlineLoading || (retrievingSource !== null && retrievingSource !== origin)
                "
                @click="retrieveSource(origin)"
              >
                {{ t("lyricManager.retrieve") }}
              </SButton>
            </div>
          </div>
          <div v-if="!lyricManager.track.value" class="p-6 text-center text-on-surface-variant/60">
            {{ t("lyricManager.chooseTrack") }}
          </div>
        </div>
        <div
          v-if="lyricManager.track.value"
          class="shrink-0 flex flex-col gap-2 border-t border-solid border-outline-variant/15 pt-3"
        >
          <div class="truncate text-xs text-on-surface-variant/60" :title="currentLyricDescription">
            {{ currentLyricDescription }}
          </div>
          <SAlert
            v-if="smartSelection"
            role="status"
            type="info"
            :title="t('lyricManager.smartSelectionActive')"
          >
            {{ t("lyricManager.smartSelectionDescription") }}
          </SAlert>
          <SButton
            v-if="preference.pinned && !candidateGroups[0].items.length && !matchLoading"
            variant="secondary"
            :disabled="candidateActionId !== null"
            @click="changeSelection('unpin')"
          >
            <template #icon><IconLucidePinOff /></template>
            {{ t("lyricManager.unpinVersion") }}
          </SButton>
          <SButton
            variant="secondary"
            :disabled="candidateActionId !== null"
            :loading="candidateActionId === 'instrumental'"
            @click="changeSelection('instrumental')"
          >
            <template #icon><IconLucideMusic2 /></template>
            {{
              t(instrumental ? "lyricManager.unmarkInstrumental" : "lyricManager.markInstrumental")
            }}
          </SButton>
          <div class="flex gap-2">
            <SDropdownMenu
              :items="importMenuItems"
              side="top"
              align="start"
              trigger-class="flex-1 w-full"
              @select="onImportMenuSelect"
            >
              <template #trigger>
                <SButton type="primary" class="w-full" :loading="loading">
                  <template #icon><IconLucidePlus /></template>
                  {{ t("lyricManager.import") }}
                  <IconLucideChevronDown class="size-4" />
                </SButton>
              </template>
            </SDropdownMenu>
            <SDropdownMenu :items="moreMenuItems" side="top" align="end" @select="onMoreMenuSelect">
              <template #trigger>
                <SButton variant="secondary" circle :title="t('lyricManager.moreActions')">
                  <template #icon><IconLucideEllipsis /></template>
                </SButton>
              </template>
            </SDropdownMenu>
          </div>
        </div>
      </section>
      <LyricCandidateDetails
        v-if="focusedCandidate && lyricManager.track.value"
        :key="lyricManager.track.value.source + ':' + lyricManager.track.value.id"
        :candidate="focusedCandidate"
        :track="lyricManager.track.value"
        :source-label="candidateSourceLabel(focusedCandidate)"
        :in-use="usedCandidate?.id === focusedCandidate.id"
        :selected="isCandidateExplicitlySelected(focusedCandidate)"
        :confirmed="isConfirmed(focusedCandidate)"
        :loading="candidateActionId !== null"
        :can-delete="
          (focusedCandidate.local || focusedCandidate.origin !== 'localTtml') &&
          !isCandidateExplicitlySelected(focusedCandidate) &&
          usedCandidate?.id !== focusedCandidate.id
        "
        :source-url="candidateSourceUrl(focusedCandidate)"
        @confirm="changeSelection('confirm', focusedCandidate)"
        @pin="changeSelection('pin', focusedCandidate)"
        @unpin="changeSelection('unpin', focusedCandidate)"
        @unconfirm="changeSelection('unconfirm', focusedCandidate)"
        @convert="convertCandidate(focusedCandidate)"
        @search="openCustomSearch"
        @edit="openOptimize(focusedCandidate)"
        @refetch="refetchCandidate(focusedCandidate)"
        @remove="deleteCandidate(focusedCandidate)"
        @source="openCandidateSourceUrl(focusedCandidate)"
      />
      <div
        v-else
        class="flex min-h-0 items-center justify-center rounded-xl border border-solid border-outline-variant/15 bg-surface-panel p-8 text-center text-on-surface-variant/60"
      >
        {{
          t(matchLoading || onlineLoading ? "lyricManager.matching" : "lyricManager.chooseVersion")
        }}
      </div>
    </div>
  </SDialog>

  <SDialog
    v-model:open="legacyFailuresOpen"
    :title="t('lyricManager.legacyFailures')"
    width="min(720px,92vw)"
    height="min(420px,75vh)"
  >
    <ul class="space-y-3 px-6 pb-5">
      <li v-for="(entry, index) in legacyFailures" :key="index" class="break-all">
        <strong>{{ entry.file }}</strong>
        <div>{{ entry.reason }}</div>
      </li>
    </ul>
  </SDialog>

  <LyricSourceSearchDialog
    v-if="customSearchOpen && searchSource && lyricManager.track.value"
    v-model:open="customSearchOpen"
    :source="searchSource"
    :track="lyricManager.track.value"
    :mode="customSearchMode"
    @saved="applySourceVersion"
  />

  <LyricMultiSourceSearchDialog
    v-if="multiSearchOpen && lyricManager.track.value"
    v-model:open="multiSearchOpen"
    :track="lyricManager.track.value"
    @saved="applySourceVersion"
  />

  <SDialog
    v-model:open="textImportOpen"
    :title="t('lyricManager.textImportTitle')"
    variant="settings"
    width="min(640px,92vw)"
  >
    <div class="flex flex-col gap-3">
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label class="flex flex-col gap-1.5 text-sm">
          <span class="text-on-surface-variant">{{ t("lyricManager.textImportFormat") }}</span>
          <SSelect v-model="textImportFormat" :options="textImportFormatOptions" />
        </label>
        <label class="flex flex-col gap-1.5 text-sm">
          <span class="text-on-surface-variant">{{ t("lyricManager.textImportFilename") }}</span>
          <SInput v-model="textImportFilename" />
        </label>
      </div>
      <SInput
        v-model="textImportContent"
        type="textarea"
        :rows="12"
        resize="vertical"
        :placeholder="t('lyricManager.textImportPlaceholder')"
        class="font-mono"
      />
    </div>
    <template #footer="{ close }">
      <SButton variant="secondary" @click="close">{{ t("common.cancel") }}</SButton>
      <SButton type="primary" :loading="loading" @click="importFromText">
        {{ t("lyricManager.textImportConfirm") }}
      </SButton>
    </template>
  </SDialog>

  <SDialog
    v-model:open="syncOpen"
    :title="t('lyricManager.syncTitle')"
    variant="settings"
    width="560px"
  >
    <div class="flex flex-col gap-3">
      <div class="flex gap-2">
        <SInput
          v-model="syncQuery"
          class="flex-1"
          :placeholder="t('lyricManager.searchTrackPlaceholder')"
          @keydown.enter="searchSyncTargets"
        />
        <SButton variant="secondary" :loading="syncLoading" @click="searchSyncTargets">
          {{ t("common.search") }}
        </SButton>
      </div>
      <div v-if="syncResults.length" class="max-h-72 overflow-y-auto flex flex-col gap-1">
        <SCheckbox
          v-for="track in syncResults"
          :key="trackKey(track)"
          :checked="syncSelected.some((item) => trackKey(item) === trackKey(track))"
          class="w-full! rounded-xl bg-surface-panel border border-solid border-outline-variant/15 px-4 py-3 hover:bg-on-surface/5"
          @update:checked="toggleSyncTarget(track, $event)"
        >
          <div class="flex items-center gap-2 min-w-0">
            <SImg v-if="track.cover" :src="track.cover" class="size-9 rounded shrink-0" />
            <div v-else class="size-9 rounded bg-surface flex items-center justify-center shrink-0">
              <IconLucideDisc3 class="size-4 text-on-surface-variant/45" />
            </div>
            <div class="min-w-0">
              <div class="text-sm truncate">{{ track.title }}</div>
              <div class="text-xs text-on-surface-variant/60 truncate">
                {{ track.artists.map((artist) => artist.name).join(" / ") }} · {{ track.id }}
              </div>
            </div>
          </div>
        </SCheckbox>
      </div>
      <div v-else class="py-6 text-center text-sm text-on-surface-variant/60">
        {{ t("lyricManager.searchTrackHint") }}
      </div>
    </div>
    <template #footer="{ close }">
      <SButton variant="secondary" @click="close">{{ t("common.cancel") }}</SButton>
      <SButton
        type="primary"
        :disabled="syncSelected.length === 0"
        :loading="syncLoading"
        @click="applyToTargets"
      >
        {{ t("lyricManager.applyToTracks", { count: syncSelected.length }) }}
      </SButton>
    </template>
  </SDialog>

  <LyricOptimizeDialog />
</template>
