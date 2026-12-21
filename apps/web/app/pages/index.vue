<script setup lang="ts">
import type { Project } from "@zuhause/core";

const api = useApi();
const projects = ref<Project[]>([]);
const name = ref("");
const error = ref<string>();

onMounted(async () => {
  try {
    projects.value = await api.listProjects();
  } catch (e) {
    error.value = (e as Error).message;
  }
});

async function create() {
  const trimmed = name.value.trim();
  if (!trimmed) return;
  try {
    const project = await api.createProject({ name: trimmed });
    projects.value.unshift(project);
    name.value = "";
  } catch (e) {
    error.value = (e as Error).message;
  }
}
</script>

<template>
  <main class="page">
    <h1>zuhause</h1>
    <p class="lead">Plan the furniture and layout of your home.</p>

    <form class="create" @submit.prevent="create">
      <label for="project-name">New project</label>
      <input id="project-name" v-model="name" placeholder="e.g. Flat in Leipzig" />
      <button type="submit">Create</button>
    </form>

    <p v-if="error" role="alert">{{ error }}</p>

    <ul class="projects">
      <li v-for="p in projects" :key="p.id">
        <strong>{{ p.name }}</strong>
        <span>{{ p.plan.rooms.length }} rooms · {{ p.plan.furniture.length }} pieces</span>
      </li>
    </ul>
  </main>
</template>
