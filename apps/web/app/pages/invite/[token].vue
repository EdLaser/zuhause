<script setup lang="ts">
/** What an invitation link opens: creating an account. */
const token = String(useRoute().params.token);
const api = useApi();
const { user } = useSession();
const state = ref<"checking" | "valid" | "used" | "failed">("checking");

onMounted(async () => {
  try {
    await api.checkInvitation(token);
    state.value = "valid";
  } catch (e) {
    state.value = errorStatus(e) === 404 ? "used" : "failed";
  }
});

useHead({
  title: "Einladung · zuhause",
  // The address is the key to an account: keep it out of search engines and other sites' logs.
  meta: [
    { name: "robots", content: "noindex" },
    { name: "referrer", content: "no-referrer" },
  ],
});
</script>

<template>
  <div>
    <AppHeader />
    <main class="page">
      <template v-if="user">
        <h1>Du hast schon ein Konto.</h1>
        <p class="lead">
          Du bist als {{ user.name }} angemeldet. Die Einladung ist für jemand anderen: Schick den
          Link weiter oder melde dich vorher ab.
        </p>
        <NuxtLink to="/">Zu deinen Wohnungen</NuxtLink>
      </template>
      <template v-else-if="state === 'valid'">
        <h1>Willkommen bei zuhause.</h1>
        <p class="lead">
          Leg dein Konto an. Dann zeichnest du deine Räume, stellst Möbel mit echten Maßen hinein
          und siehst sofort, ob sie passen.
        </p>
        <AccountForm :invitation="token" />
      </template>
      <template v-else-if="state === 'used'">
        <h1>Diese Einladung gilt nicht mehr.</h1>
        <p class="lead">
          Jede Einladung gilt einmal und sieben Tage lang. Bitte die Person, die sie dir geschickt
          hat, um eine neue.
        </p>
        <NuxtLink to="/login">Du hast schon ein Konto? Anmelden</NuxtLink>
      </template>
      <p v-else-if="state === 'failed'" role="alert">
        Die Einladung konnte nicht geprüft werden. Prüf deine Verbindung und lade die Seite neu.
      </p>
      <p v-else>Lädt …</p>
    </main>
  </div>
</template>

<style scoped>
.page {
  max-width: 30rem;
  margin: 0 auto;
  padding: 3.5rem 1.5rem;
}
h1 {
  font-size: 3rem;
}
.lead {
  margin: 0.75rem 0 2.5rem;
  font-size: 1.125rem;
  color: var(--ink-soft);
}
</style>
