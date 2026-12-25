<script setup lang="ts">
import type { ShareRole, Sharing } from "@zuhause/core";

/** Who has access: links to look or to plan together, and the people who joined. */
const open = defineModel<boolean>({ required: true });
const { project, plan, view, focusRoom } = useEditor();
const api = useApi();
const isOwner = project.role === "owner";

const sharing = ref<Sharing>();
const note = ref<string>();
const busy = ref(false);

/** Runs one change; the dialog says so when it fails. */
async function run(change: () => Promise<unknown>, failed: string) {
  busy.value = true;
  note.value = undefined;
  try {
    await change();
  } catch {
    note.value = failed;
  } finally {
    busy.value = false;
  }
}

const load = async () => {
  sharing.value = await api.getSharing(project.id);
};
watch(open, (o) => {
  if (o && isOwner) void run(load, "Die Freigaben konnten nicht geladen werden.");
});

const kinds: { role: ShareRole; title: string; text: string }[] = [
  {
    role: "viewer",
    title: "Ansehen",
    text: "Wer den Link hat, sieht den Plan in 2D und 3D und kann hindurchgehen. Ohne Konto, ohne etwas zu ändern.",
  },
  {
    role: "editor",
    title: "Mitplanen",
    text: "Wer den Link hat, kann mit eigenem Konto beitreten und alles im Plan ändern.",
  },
];
const url = (token: string) => `${window.location.origin}/shared/${token}`;
/** Opens the room tour; copied while on it, it starts in the same room. */
const tourUrl = (token: string) => {
  const room = view.value === "tour" ? focusRoom.value?.id : undefined;
  return `${url(token)}?${new URLSearchParams({ view: "tour", ...(room && { room }) })}`;
};

const setLink = (role: ShareRole, active: boolean) =>
  run(async () => {
    sharing.value = await api.setShareLink(project.id, role, active);
  }, "Der Link konnte nicht geändert werden. Versuch es noch einmal.");

const copied = ref<ShareRole | "tour">();
watch([open, sharing], () => (copied.value = undefined));
async function copy(what: ShareRole | "tour", address: string) {
  try {
    await navigator.clipboard.writeText(address);
    copied.value = what;
  } catch {
    note.value = "Kopieren ging nicht. Markier den Link und kopier ihn von Hand.";
  }
}

const removeMember = (id: string) =>
  run(async () => {
    await api.removeMember(project.id, id);
    await load();
  }, "Die Person konnte nicht entfernt werden. Versuch es noch einmal.");

const leave = () =>
  run(async () => {
    await api.removeMember(project.id, "me");
    await navigateTo("/");
  }, "Das hat nicht geklappt. Versuch es noch einmal.");
</script>

<template>
  <Dialog v-model="open">
    <template #title>{{ isOwner ? "Teilen" : "Geteilte Wohnung" }}</template>
    <template #body>
      <template v-if="isOwner">
        <template v-if="sharing">
          <section v-for="kind in kinds" :key="kind.role" class="kind">
            <h3>{{ kind.title }}</h3>
            <p>{{ kind.text }}</p>
            <template v-if="sharing.links[kind.role]">
              <div class="link">
                <Input
                  :model-value="url(sharing.links[kind.role]!)"
                  readonly
                  :aria-label="`Link: ${kind.title}`"
                  @focus="($event.target as HTMLInputElement).select()"
                />
                <Button class="ink" @click="copy(kind.role, url(sharing.links[kind.role]!))">{{
                  copied === kind.role ? "Kopiert" : "Kopieren"
                }}</Button>
              </div>
              <div class="more">
                <Button
                  v-if="kind.role === 'viewer' && plan.rooms.length"
                  @click="copy('tour', tourUrl(sharing.links.viewer!))"
                  >{{
                    copied === "tour" ? "Rundgang kopiert" : "Link zum Rundgang kopieren"
                  }}</Button
                >
                <Button :disabled="busy" @click="setLink(kind.role, false)">Link abschalten</Button>
              </div>
            </template>
            <Button v-else :disabled="busy" @click="setLink(kind.role, true)"
              >Link erstellen</Button
            >
          </section>
          <section v-if="sharing.members.length" class="kind">
            <h3>Planen mit</h3>
            <ul>
              <li v-for="m in sharing.members" :key="m.id">
                <span>{{ m.name }} <small>{{ m.email }}</small></span>
                <Button
                  :disabled="busy"
                  :aria-label="`${m.name} entfernen`"
                  @click="removeMember(m.id)"
                  >Entfernen</Button
                >
              </li>
            </ul>
          </section>
        </template>
        <p v-else-if="!note">Lädt …</p>
      </template>
      <section v-else class="kind">
        <p>
          Diese Wohnung gehört {{ project.owner ?? "jemand anderem" }}. Ihr plant sie gemeinsam.
        </p>
        <Button :disabled="busy" @click="leave">Nicht mehr mitplanen</Button>
      </section>
      <p v-if="note" class="error" role="alert">{{ note }}</p>
    </template>
    <template #footer="{ close }">
      <Button @click="close()">Schließen</Button>
    </template>
  </Dialog>
</template>

<style scoped>
.kind {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.6rem;
  padding: 1rem 0;
  border-top: var(--rule-thin);
}
h3 {
  font-size: 1.0625rem;
  font-weight: 600;
}
p {
  margin: 0;
  font-size: 0.9375rem;
}
.link {
  display: flex;
  width: 100%;
}
.more {
  display: flex;
  flex-wrap: wrap;
}
.more :deep(.akaza-button) {
  margin: 0 -1px -1px 0;
}
.link :deep(.akaza-button) {
  flex: none;
  min-width: 6.5rem;
}
ul {
  width: 100%;
  margin: 0;
  padding: 0;
  list-style: none;
}
li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.4rem 0;
}
li span {
  min-width: 0;
  overflow-wrap: anywhere;
}
small {
  display: block;
  font-size: 0.8125rem;
  color: var(--ink-soft);
}
.error {
  padding: 0.5rem 0.6rem;
  border: 2px solid var(--ink);
  font-weight: 500;
}
</style>
