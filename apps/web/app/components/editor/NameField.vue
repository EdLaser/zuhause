<script setup lang="ts">
/** Renames the selected piece or room. Left empty, it keeps the name it has. */
const props = defineProps<{ name: string; maxlength: number }>();
const emit = defineEmits<{ rename: [name: string] }>();

const text = ref(props.name);
const showReal = () => (text.value = props.name);
watch(() => props.name, showReal);

async function commit() {
  const name = text.value.trim();
  if (name && name !== props.name) emit("rename", name);
  await nextTick();
  showReal();
}
</script>

<template>
  <Field label="Name">
    <Input v-model="text" :maxlength="maxlength" @change="commit" />
  </Field>
</template>
