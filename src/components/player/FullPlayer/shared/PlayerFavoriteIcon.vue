<script setup lang="ts">
const props = defineProps<{ active: boolean; heart?: boolean }>();
const pulse = ref(false);

// 仅响应当前歌曲的收藏变化，初次挂载已收藏歌曲时不播放动画
watch(
  () => props.active,
  (active) => {
    pulse.value = active;
  },
);
</script>

<template>
  <SIconSwap
    :active="active"
    :class="[heart ? 'size-[18px]' : 'size-4', { 'favorite-pulse': pulse }]"
    @animationend.self="pulse = false"
  >
    <template #on>
      <IconMaterialSymbolsFavoriteRounded v-if="heart" class="translate-y-px" />
      <IconSpAmStarFilled v-else />
    </template>
    <template #off>
      <IconMaterialSymbolsFavoriteOutlineRounded v-if="heart" class="translate-y-px" />
      <IconSpAmStar v-else />
    </template>
  </SIconSwap>
</template>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .favorite-pulse {
    animation: favorite-pulse 760ms cubic-bezier(0.22, 0.7, 0.32, 1);
  }
}

@keyframes favorite-pulse {
  0% {
    transform: scale(1);
  }
  36% {
    transform: scale(1.48);
    filter: drop-shadow(0 0 4px currentColor);
  }
  72% {
    transform: scale(0.96);
    filter: drop-shadow(0 0 1px currentColor);
  }
  100% {
    transform: scale(1);
    filter: none;
  }
}
</style>
