<script setup lang="ts">
/** Says right at the form that a piece was saved, and leads to it. Focused when it appears. */
const props = defineProps<{ name?: string }>();
const emit = defineEmits<{ show: [] }>();

const link = ref<HTMLButtonElement>();
watch(
  () => props.name,
  async (name) => {
    if (!name) return;
    await nextTick();
    link.value?.focus();
  },
);
</script>

<template>
  <div role="status">
    <p v-if="name" class="added">
      „{{ name }}“ ist jetzt im Katalog.
      <button ref="link" type="button" @click="emit('show')">Im Katalog zeigen</button>
    </p>
  </div>
</template>

<style scoped>
.added {
  margin: 0;
  padding: 0.5rem 0.6rem;
  font-size: 0.9375rem;
  border: 2px solid var(--ink);
  overflow-wrap: anywhere;
}
button {
  padding: 0;
  font: inherit;
  font-weight: 500;
  color: var(--ink);
  background: none;
  border: 0;
  text-decoration: underline;
  text-underline-offset: 0.2em;
  cursor: pointer;
}
</style>
