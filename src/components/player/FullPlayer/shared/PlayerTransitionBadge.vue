<script setup lang="ts">
import { useStatusStore } from "@/stores/status";

const status = useStatusStore();
const { t } = useI18n();
</script>

<template>
  <span
    class="apple-transition-shine whitespace-nowrap rounded-[4px] bg-cover/15 px-1.5 py-0.5 text-[max(1.5vh,13px)] leading-none text-cover/80"
    role="status"
  >
    {{ status.transitionMode === "automix" ? t("player.automixing") : t("player.transitioning") }}
  </span>
</template>

<style scoped>
.apple-transition-shine {
  color: transparent;
  background: linear-gradient(
    100deg,
    rgb(var(--s-cover) / 0.6) 40%,
    rgb(var(--s-cover)) 50%,
    rgb(var(--s-cover) / 0.6) 60%
  );
  background-size: 200% 100%;
  background-clip: text;
  animation: apple-transition-shine 1.4s linear infinite;

  @media (prefers-reduced-motion: reduce) {
    animation: none;
    background: none;
    color: rgb(var(--s-cover));
  }
}

@keyframes apple-transition-shine {
  from {
    background-position: 100% center;
  }
  to {
    background-position: -100% center;
  }
}
</style>
