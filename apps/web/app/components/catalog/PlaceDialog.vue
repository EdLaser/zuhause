<script setup lang="ts">
import type { CatalogItem, Project } from "@zuhause/core";

/** Asks which apartment a catalog piece goes into; the editor then places it there. */
const props = defineProps<{ item?: CatalogItem }>();
const open = defineModel<boolean>({ required: true });

const api = useApi();
const projects = ref<Project[]>();
const failed = ref(false);
async function load() {
  failed.value = false;
  try {
    // Someone else's plan that can only be viewed takes no furniture.
    projects.value = (await api.listProjects()).filter((p) => p.role !== "viewer");
  } catch {
    failed.value = true;
  }
}
watch(open, (o) => void (o && load()));

const furniture = (p: Project) =>
  p.plan.furniture.length === 1 ? "1 Möbel" : `${p.plan.furniture.length} Möbel`;
</script>

<template>
  <Dialog v-model="open">
    <template #title>In welche Wohnung?</template>
    <template #body>
      <p class="piece">
        „{{ props.item?.name }}“ kommt in den größten Raum. Dort schiebst du es zurecht.
      </p>
      <div v-if="failed" role="alert">
        <p>Deine Wohnungen konnten nicht geladen werden.</p>
        <Button @click="load">Noch einmal laden</Button>
      </div>
      <p v-else-if="!projects" role="status">Deine Wohnungen werden geladen …</p>
      <p v-else-if="!projects.length">
        Du hast noch keine Wohnung angelegt.
        <NuxtLink to="/">Zu deinen Wohnungen</NuxtLink>
      </p>
      <ul v-else>
        <li v-for="p in projects" :key="p.id">
          <NuxtLink
            v-if="p.plan.rooms.length"
            class="home"
            :to="{ path: `/projects/${p.id}`, query: { moebel: props.item?.id } }"
          >
            <strong>{{ p.name }}</strong>
            <span>{{ furniture(p) }}</span>
          </NuxtLink>
          <span v-else class="home">
            <strong>{{ p.name }}</strong>
            <span>Noch kein Raum gezeichnet</span>
          </span>
        </li>
      </ul>
    </template>
    <template #footer="{ close }">
      <Button @click="close()">Abbrechen</Button>
    </template>
  </Dialog>
</template>

<style scoped>
.piece {
  margin: 0 0 1rem;
  overflow-wrap: anywhere;
}
ul {
  margin: 0 0 1.5rem;
  padding: 0;
  list-style: none;
  border-top: var(--rule-thin);
}
.home {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0 1rem;
  min-height: 2.75rem;
  padding: 0.5rem 0.25rem;
  text-decoration: none;
  border-bottom: 1px solid var(--rule);
}
a.home:hover {
  background: var(--ground);
}
.home strong {
  font-weight: 600;
  overflow-wrap: anywhere;
}
.home span {
  font-size: 0.9375rem;
  color: var(--ink-soft);
}
span.home strong {
  font-weight: 400;
  color: var(--ink-soft);
}
</style>
