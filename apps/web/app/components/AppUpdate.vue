<script setup lang="ts">
/** Offers a new version once it is downloaded; until then the running one stays. */
const { available, postponed, updating, update } = useAppUpdate();

// An installed app is rarely reloaded, so it also looks for a new version whenever it is opened.
async function check() {
  if (document.hidden || !("serviceWorker" in navigator)) return;
  try {
    await (await navigator.serviceWorker.getRegistration())?.update();
  } catch {
    // Offline: next time.
  }
}
onMounted(() => document.addEventListener("visibilitychange", check));
onBeforeUnmount(() => document.removeEventListener("visibilitychange", check));
</script>

<template>
  <div v-if="available && !postponed" class="update" role="status">
    <span>Es gibt eine neue Version.</span>
    <div class="strip">
      <Button class="ink" @click="update" :loading="updating">Aktualisieren</Button>
      <Button @click="postponed = true">Später</Button>
    </div>
  </div>
</template>

<style scoped>
.update {
  position: fixed;
  left: 50%;
  bottom: calc(1.25rem + env(safe-area-inset-bottom));
  z-index: 40;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem 1.25rem;
  width: max-content;
  max-width: calc(100% - 2rem);
  padding: 0.75rem 1rem;
  background: var(--paper);
  border: var(--rule-heavy);
  translate: -50% 0;
}
.strip {
  display: flex;
}
</style>
