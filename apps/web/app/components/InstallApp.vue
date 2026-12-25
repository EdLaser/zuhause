<script setup lang="ts">
/**
 * How to put zuhause on the home screen: a button where the browser offers one, the steps on
 * iPhone and iPad, where only the person can do it. Shows nothing when already installed.
 */
const props = defineProps<{ dismissible?: boolean }>();
const pwa = usePWA();

const DISMISSED = "zuhause-install-dismissed";
const dismissed = ref(props.dismissible && localStorage.getItem(DISMISSED) !== null);
function dismiss() {
  localStorage.setItem(DISMISSED, "1");
  dismissed.value = true;
}

// iPads call themselves Macs, but Macs have no touch screen.
const ios =
  /iPhone|iPad/.test(navigator.userAgent) ||
  (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);
const canPrompt = computed(() => pwa?.showInstallPrompt === true);
const visible = computed(
  () => !dismissed.value && !pwa?.isPWAInstalled && (canPrompt.value || ios),
);
</script>

<template>
  <section v-if="visible" class="install-app" aria-labelledby="install-title">
    <h2 id="install-title">zuhause als App</h2>
    <p v-if="canPrompt">Öffnet sich ohne Browser und zeigt deine Pläne auch ohne Verbindung.</p>
    <p v-else>
      Tippe im Browser auf „Teilen“ und dann auf „Zum Home-Bildschirm“. Die App zeigt deine Pläne
      auch ohne Verbindung. Dort meldest du dich einmal neu an.
    </p>
    <div class="strip">
      <Button v-if="canPrompt" class="ink" @click="pwa?.install()">Installieren</Button>
      <Button v-if="dismissible" @click="dismiss">Nicht mehr zeigen</Button>
    </div>
  </section>
</template>

<style scoped>
.install-app {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.75rem;
  padding: 1.25rem;
  background: var(--paper);
  border: var(--rule-thin);
}
h2 {
  font-size: 1.25rem;
  font-weight: 600;
}
p {
  margin: 0;
  max-width: 52ch;
}
.strip {
  display: flex;
}
</style>
