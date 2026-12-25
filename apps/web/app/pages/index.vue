<script setup lang="ts">
import { area, type Project, planeOf } from "@zuhause/core";

const api = useApi();
const online = useOnline();
const projects = ref<Project[]>();
const name = ref("");
const error = ref<string>();
const creating = ref(false);

onMounted(async () => {
  try {
    projects.value = await api.listProjects();
  } catch {
    error.value =
      "Die Projekte konnten nicht geladen werden. Prüf deine Verbindung und lade die Seite neu.";
    projects.value = [];
  }
});

async function create() {
  const trimmed = name.value.trim();
  if (!trimmed)
    return (error.value = "Gib deinem Projekt einen Namen, zum Beispiel „Wohnung Gohlis“.");
  creating.value = true;
  error.value = undefined;
  try {
    const project = await api.createProject({ name: trimmed });
    await navigateTo(`/projects/${project.id}`);
  } catch {
    error.value = "Das Projekt konnte nicht angelegt werden. Versuch es noch einmal.";
  } finally {
    creating.value = false;
  }
}

const sqm = (p: Project) =>
  (p.plan.rooms.reduce((s, r) => s + area(r.outline), 0) / 1e6).toFixed(1).replace(".", ",");
const updated = (iso: string) =>
  new Date(iso).toLocaleDateString("de-DE", { day: "numeric", month: "long" });

useHead({ title: "Projekte · zuhause" });
</script>

<template>
  <div class="home">
    <AppHeader />
    <main class="page">
      <h1>Deine Wohnungen</h1>
      <p class="lead">
        Zeichne deine Räume, stell Möbel mit echten Maßen hinein und sieh sofort, ob sie passen.
      </p>

      <form class="create" novalidate @submit.prevent="create">
        <Field label="Neues Projekt" class="grow">
          <Input v-model="name" placeholder="z. B. Wohnung Gohlis" />
        </Field>
        <Button type="submit" class="primary" :loading="creating">Anlegen</Button>
      </form>
      <p v-if="!online" class="empty" role="status">
        Du bist offline und siehst den zuletzt geladenen Stand.
      </p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>

      <ul v-if="projects?.length" class="projects">
        <li v-for="p in projects" :key="p.id">
          <NuxtLink :to="`/projects/${p.id}`">
            <span class="plan">
              <PlanThumb
                v-if="p.plan.rooms.length"
                :rooms="
                  p.plan.rooms.map((r, i, rooms) => ({
                    outline: r.outline,
                    plane: planeOf(rooms, i),
                  }))
                "
                :mm-per-px="PLAN_THUMB_MM_PER_PX"
                shell
              />
              <span v-else class="no-plan">Noch kein Raum</span>
            </span>
            <strong>{{ p.name }}</strong>
            <span class="meta"
              ><template v-if="p.owner">Geteilt von {{ p.owner }} · </template
              >{{ p.plan.rooms.length }} Räume · {{ sqm(p) }} m² ·
              {{ p.plan.furniture.length }} Möbel</span
            >
            <span class="date">{{ updated(p.updatedAt) }}</span>
          </NuxtLink>
        </li>
      </ul>
      <p v-else-if="projects" class="empty">
        Noch kein Projekt. Leg oben eins an, dann zeichnest du den ersten Raum.
      </p>
      <InstallApp class="install" dismissible />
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
}
.lead {
  margin: 0.75rem 0 2.5rem;
  font-size: 1.125rem;
  max-width: 48ch;
  color: var(--ink-soft);
}
.create {
  display: flex;
  align-items: flex-end;
}
.create .grow {
  flex: 1;
}
.create :deep(.akaza-button) {
  border-left: 0;
}
.error {
  margin: 0.75rem 0 0;
  padding: 0.5rem 0.6rem;
  border: 2px solid var(--ink);
  font-weight: 500;
}
.projects {
  list-style: none;
  margin: 2.5rem 0 0;
  padding: 0;
  border-top: var(--rule-heavy);
}
.projects a {
  display: grid;
  grid-template-columns: 8.5rem 1fr auto;
  align-items: start;
  gap: 0.15rem 1.25rem;
  padding: 1rem 0;
  border-bottom: var(--rule-thin);
  text-decoration: none;
}
.projects a:hover strong {
  text-decoration: underline;
  text-decoration-color: var(--yellow);
  text-decoration-thickness: 3px;
}
.projects strong {
  grid-row: 1;
  grid-column: 2;
  align-self: end;
  font-size: 1.25rem;
  font-weight: 500;
}
.projects span {
  color: var(--ink-soft);
}
.projects .plan {
  grid-row: 1 / span 2;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 5rem;
  overflow: hidden;
  color: var(--ink-soft);
}
.projects .meta {
  grid-row: 2;
  grid-column: 2;
}
.projects .no-plan {
  font-size: 0.8125rem;
}
.projects .date {
  grid-row: 1;
  grid-column: 3;
  align-self: center;
}
@media (max-width: 560px) {
  .projects a {
    grid-template-columns: 1fr auto;
  }
  .projects .plan:has(.no-plan) {
    display: none;
  }
  .projects .plan {
    min-height: 0;
    grid-row: auto;
    grid-column: 1 / -1;
    justify-content: flex-start;
    margin-bottom: 0.5rem;
  }
  .projects strong,
  .projects .meta {
    grid-column: 1;
  }
  .projects strong {
    grid-row: 2;
  }
  .projects .meta {
    grid-row: 3;
  }
  .projects .date {
    grid-row: 2;
    grid-column: 2;
  }
}
.install {
  margin-top: 2.5rem;
}
.empty {
  margin-top: 2.5rem;
  color: var(--ink-soft);
}
</style>
