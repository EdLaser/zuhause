<script setup lang="ts">
import { planeOf } from "@zuhause/core";
import type { Project } from "@zuhause/core";

/** What a share link opens: the project to look at, or an invitation to plan together. */
const route = useRoute();
const api = useApi();
const { user } = useSession();
const token = String(route.params.token);
const project = ref<Project>();
const error = ref<string>();
const joining = ref(false);

onMounted(async () => {
  try {
    project.value = await api.getShared(token);
  } catch (e) {
    error.value =
      errorStatus(e) === 404
        ? "Dieser Link gilt nicht mehr. Frag die Person, die ihn dir geschickt hat, nach einem neuen."
        : "Das Projekt konnte nicht geladen werden. Versuch es noch einmal.";
  }
});

async function join() {
  joining.value = true;
  error.value = undefined;
  try {
    const { id } = await api.joinShared(token);
    await navigateTo(`/projects/${id}`);
  } catch {
    error.value = "Das hat nicht geklappt. Versuch es noch einmal.";
  } finally {
    joining.value = false;
  }
}

useHead({
  title: () => (project.value ? `${project.value.name} · zuhause` : "zuhause"),
  // The address is the key to the project: keep it out of search engines and other sites' logs.
  meta: [
    { name: "robots", content: "noindex" },
    { name: "referrer", content: "no-referrer" },
  ],
});
</script>

<template>
  <ProjectEditor v-if="project?.role === 'viewer'" :project="project" :share-token="token" />
  <div v-else>
    <AppHeader />
    <main class="page">
      <template v-if="project">
        <h1>{{ project.name }}</h1>
        <p class="lead">
          {{ project.owner ?? "Jemand" }} lädt dich ein, diese Wohnung gemeinsam zu planen. Du
          kannst Räume und Möbel ändern.
        </p>
        <PlanThumb
          v-if="project.plan.rooms.length"
          class="thumb"
          :rooms="
            project.plan.rooms.map((r, i, rooms) => ({
              outline: r.outline,
              plane: planeOf(rooms, i),
            }))
          "
          :mm-per-px="PLAN_THUMB_MM_PER_PX / 2"
          shell
        />
        <Button v-if="user" class="primary" :loading="joining" @click="join">Mitplanen</Button>
        <template v-else>
          <p>
            Dafür brauchst du ein Konto. Konten gibt es auf Einladung: Frag
            {{ project.owner ?? "die Person, die dir den Link geschickt hat" }} danach und öffne
            diesen Link dann noch einmal.
          </p>
          <Button
            class="primary"
            @click="navigateTo({ path: '/login', query: { next: route.path } })"
            >Anmelden</Button
          >
        </template>
      </template>
      <p v-else-if="!error">Lädt …</p>
      <p v-if="error" role="alert" class="error">{{ error }}</p>
    </main>
  </div>
</template>

<style scoped>
.page {
  max-width: 44rem;
  margin: 0 auto;
  padding: 3.5rem 1.5rem;
}
h1 {
  font-size: 3rem;
  overflow-wrap: anywhere;
}
.lead {
  margin: 0.75rem 0 2rem;
  font-size: 1.125rem;
  max-width: 48ch;
  color: var(--ink-soft);
}
.thumb {
  display: block;
  max-width: 100%;
  margin-bottom: 2rem;
}
.error {
  padding: 0.5rem 0.6rem;
  border: 2px solid var(--ink);
  font-weight: 500;
}
</style>
