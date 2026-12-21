<script setup lang="ts">
import type { Project } from "@zuhause/core";

const route = useRoute();
const api = useApi();
const project = ref<Project>();
const error = ref<string>();

onMounted(async () => {
  try {
    project.value = await api.getProject(String(route.params.id));
  } catch {
    error.value = "Dieses Projekt konnte nicht geladen werden.";
  }
});

useHead({ title: () => (project.value ? `${project.value.name} · zuhause` : "zuhause") });
</script>

<template>
  <ProjectEditor v-if="project" :project="project" />
  <main v-else class="page">
    <p v-if="error" role="alert">{{ error }} <NuxtLink to="/">Zurück zu den Projekten</NuxtLink></p>
    <p v-else>Lädt …</p>
  </main>
</template>
