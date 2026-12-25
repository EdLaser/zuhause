<script setup lang="ts">
import type { Invitation, Person } from "@zuhause/core";

/** For admins: invite people and see who has an account. */
definePageMeta({
  middleware: () => {
    if (useSession().user.value?.role !== "admin") return navigateTo("/");
  },
});

const api = useApi();
const people = ref<Person[]>();
const invitations = ref<Invitation[]>([]);
const loadError = ref(false);
onMounted(async () => {
  try {
    [people.value, invitations.value] = await Promise.all([
      api.listPeople(),
      api.listInvitations(),
    ]);
  } catch {
    loadError.value = true;
  }
});

const url = (i: Invitation) => `${window.location.origin}/invite/${i.token}`;
const date = (iso: string) =>
  new Date(iso).toLocaleDateString("de-DE", { day: "numeric", month: "long" });

const note = ref("");
const error = ref<string>();
const busy = ref(false);
async function invite() {
  const name = note.value.trim();
  if (!name) return (error.value = "Schreib dazu, für wen die Einladung ist.");
  busy.value = true;
  error.value = undefined;
  try {
    invitations.value = [await api.invite(name), ...invitations.value];
    note.value = "";
  } catch {
    error.value = "Die Einladung konnte nicht angelegt werden. Versuch es noch einmal.";
  } finally {
    busy.value = false;
  }
}

// Phones offer their own way to send a link, by message or mail; elsewhere it is copied.
const canSend = typeof navigator.share === "function";
const copied = ref<string>();
async function copy(i: Invitation) {
  try {
    await navigator.clipboard.writeText(url(i));
    copied.value = i.id;
  } catch {
    error.value = "Kopieren ging nicht. Markier den Link und kopier ihn von Hand.";
  }
}
async function send(i: Invitation) {
  try {
    await navigator.share({
      title: "Einladung zu zuhause",
      text: "Mit diesem Link kannst du dein Konto bei zuhause anlegen. Er gilt einmal, sieben Tage lang.",
      url: url(i),
    });
  } catch {
    // Closed without sending: nothing to do.
  }
}

async function withdraw(i: Invitation) {
  error.value = undefined;
  try {
    await api.withdrawInvitation(i.id);
    invitations.value = invitations.value.filter((other) => other.id !== i.id);
  } catch {
    error.value = "Die Einladung konnte nicht zurückgezogen werden. Lade die Seite neu.";
  }
}

useHead({ title: "Personen · zuhause" });
</script>

<template>
  <div>
    <AppHeader />
    <main class="page">
      <h1>Personen</h1>
      <p class="lead">
        Ein Konto bekommt nur, wen du einlädst. Jeder Link gilt für eine Person und sieben Tage.
      </p>

      <form class="create" novalidate @submit.prevent="invite">
        <Field label="Einladung für" class="grow">
          <Input v-model="note" placeholder="z. B. Mama" :maxlength="100" />
        </Field>
        <Button type="submit" class="primary" :loading="busy">Link erstellen</Button>
      </form>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <p v-if="loadError" class="error" role="alert">
        Die Personen konnten nicht geladen werden. Prüf deine Verbindung und lade die Seite neu.
      </p>

      <section v-if="invitations.length" aria-labelledby="open-title">
        <h2 id="open-title">Offene Einladungen</h2>
        <ul>
          <li v-for="i in invitations" :key="i.id" class="invitation">
            <span
              ><strong>{{ i.note }}</strong> <small>gilt bis {{ date(i.expiresAt) }}</small></span
            >
            <Input
              :model-value="url(i)"
              readonly
              :aria-label="`Link für ${i.note}`"
              @focus="($event.target as HTMLInputElement).select()"
            />
            <div class="strip">
              <Button v-if="canSend" class="ink" @click="send(i)">Senden</Button>
              <Button :class="{ ink: !canSend }" @click="copy(i)">{{
                copied === i.id ? "Kopiert" : "Kopieren"
              }}</Button>
              <Button @click="withdraw(i)">Zurückziehen</Button>
            </div>
          </li>
        </ul>
      </section>

      <section v-if="people" aria-labelledby="people-title">
        <h2 id="people-title">Mit Konto</h2>
        <ul>
          <li v-for="p in people" :key="p.id" class="person">
            <span><strong>{{ p.name }}</strong> <small>{{ p.email }}</small></span>
            <small>{{ p.role === "admin" ? "Admin" : `seit ${date(p.createdAt)}` }}</small>
          </li>
        </ul>
      </section>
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
section {
  margin-top: 2.5rem;
  border-top: var(--rule-heavy);
}
h2 {
  margin: 1.25rem 0 0.5rem;
  font-size: 1.25rem;
  font-weight: 600;
}
ul {
  margin: 0;
  padding: 0;
  list-style: none;
}
li {
  display: flex;
  gap: 0.6rem 1rem;
  padding: 1rem 0;
  border-bottom: var(--rule-thin);
}
.invitation {
  flex-direction: column;
}
.person {
  align-items: center;
  justify-content: space-between;
}
li span {
  min-width: 0;
  overflow-wrap: anywhere;
}
strong {
  font-weight: 600;
}
small {
  font-size: 0.875rem;
  color: var(--ink-soft);
}
.person > small {
  flex: none;
}
.person span small {
  display: block;
}
.strip {
  display: flex;
}
.error {
  margin: 0.75rem 0 0;
  padding: 0.5rem 0.6rem;
  border: 2px solid var(--ink);
  font-weight: 500;
}
</style>
