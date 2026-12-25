<script setup lang="ts">
import { MIN_PASSWORD_LENGTH } from "@zuhause/core";

const api = useApi();
const { available, updating, update } = useAppUpdate();
const { version } = useRuntimeConfig().public;
const { user, signOut, deleteAccount } = useSession();

async function leave() {
  await signOut();
  await navigateTo("/login");
}

const change = reactive({ current: "", next: "", busy: false });
const changeNote = ref<{ ok: boolean; text: string }>();
async function changePassword() {
  changeNote.value = undefined;
  if (change.next.length < MIN_PASSWORD_LENGTH)
    return (changeNote.value = {
      ok: false,
      text: `Das neue Passwort braucht mindestens ${MIN_PASSWORD_LENGTH} Zeichen.`,
    });
  change.busy = true;
  try {
    await api.changePassword({ currentPassword: change.current, newPassword: change.next });
    change.current = change.next = "";
    changeNote.value = {
      ok: true,
      text: "Passwort geändert. Auf anderen Geräten musst du dich neu anmelden.",
    };
  } catch (e) {
    changeNote.value = {
      ok: false,
      text:
        errorStatus(e) === 400
          ? "Das bisherige Passwort stimmt nicht."
          : "Das Passwort konnte nicht geändert werden. Versuch es noch einmal.",
    };
  } finally {
    change.busy = false;
  }
}

const removing = ref(false);
const removePassword = ref("");
const removeError = ref<string>();
const removeBusy = ref(false);
watch(removing, () => {
  removePassword.value = "";
  removeError.value = undefined;
});
async function remove() {
  removeBusy.value = true;
  removeError.value = undefined;
  try {
    await deleteAccount(removePassword.value);
    await navigateTo("/login");
  } catch (e) {
    removeError.value =
      errorStatus(e) === 400
        ? "Das Passwort stimmt nicht."
        : "Das Konto konnte nicht gelöscht werden. Versuch es noch einmal.";
  } finally {
    removeBusy.value = false;
  }
}

useHead({ title: "Konto · zuhause" });
</script>

<template>
  <div>
    <AppHeader />
    <main class="page">
      <h1>Dein Konto</h1>
      <p v-if="user" class="lead">{{ user.name }}, {{ user.email }}</p>
      <div class="strip">
        <Button v-if="user?.role === 'admin'" class="ink" @click="navigateTo('/people')"
          >Personen einladen</Button
        >
        <Button @click="leave">Abmelden</Button>
      </div>

      <InstallApp class="install" />

      <section class="version" aria-labelledby="version-title">
        <h2 id="version-title">Version</h2>
        <template v-if="available">
          <p>Eine neue Version ist bereit. Du hast {{ version }}.</p>
          <Button class="ink" :loading="updating" @click="update">Aktualisieren</Button>
        </template>
        <p v-else>zuhause {{ version }}. Neue Versionen werden dir hier angeboten.</p>
      </section>

      <form novalidate aria-labelledby="password-title" @submit.prevent="changePassword">
        <h2 id="password-title">Passwort ändern</h2>
        <Field label="Bisheriges Passwort">
          <Input v-model="change.current" type="password" autocomplete="current-password" />
        </Field>
        <Field label="Neues Passwort">
          <Input v-model="change.next" type="password" autocomplete="new-password" />
        </Field>
        <p v-if="changeNote" :class="{ error: !changeNote.ok }" role="status">
          {{ changeNote.text }}
        </p>
        <Button type="submit" class="ink" :loading="change.busy">Passwort ändern</Button>
      </form>

      <form novalidate aria-labelledby="delete-title" @submit.prevent="remove">
        <h2 id="delete-title">Konto löschen</h2>
        <p>
          Löscht dein Konto, deine Wohnungen und deinen Katalog endgültig, auch für alle, mit denen
          du sie teilst.
        </p>
        <Button v-if="!removing" @click="removing = true">Konto löschen …</Button>
        <template v-else>
          <Field label="Zur Bestätigung dein Passwort">
            <Input v-model="removePassword" type="password" autocomplete="current-password" />
          </Field>
          <p v-if="removeError" class="error" role="alert">{{ removeError }}</p>
          <div class="strip">
            <Button type="submit" class="ink" :disabled="!removePassword" :loading="removeBusy"
              >Endgültig löschen</Button
            >
            <Button @click="removing = false">Abbrechen</Button>
          </div>
        </template>
      </form>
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
  margin: 0.75rem 0 1.5rem;
  color: var(--ink-soft);
  overflow-wrap: anywhere;
}
form,
.version {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 1rem;
  margin-top: 2.5rem;
  padding-top: 1.25rem;
  border-top: var(--rule-heavy);
}
form > :deep(.akaza-field) {
  width: 100%;
}
.install {
  margin-top: 2.5rem;
}
h2 {
  font-size: 1.25rem;
  font-weight: 600;
}
p {
  margin: 0;
}
.strip {
  display: flex;
}
.error {
  padding: 0.5rem 0.6rem;
  border: 2px solid var(--ink);
  font-weight: 500;
}
</style>
