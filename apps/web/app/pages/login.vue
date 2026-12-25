<script setup lang="ts">
import { MIN_PASSWORD_LENGTH } from "@zuhause/core";

const route = useRoute();
const { register, signIn } = useSession();

const mode = ref<"signin" | "register">(route.query.new === undefined ? "signin" : "register");
const modes = [
  { value: "signin", label: "Anmelden" },
  { value: "register", label: "Konto anlegen" },
];
const modeModel = computed({
  get: () => mode.value,
  set: (v) => (mode.value = (Array.isArray(v) ? v[0] : v) === "register" ? "register" : "signin"),
});

const form = reactive({ name: "", email: "", password: "" });
const error = ref<string>();
const busy = ref(false);
watch(mode, () => (error.value = undefined));

async function submit() {
  const [name, email] = [form.name.trim(), form.email.trim()];
  const isNew = mode.value === "register";
  error.value = undefined;
  if (isNew && !name) return (error.value = "Sag uns, wie du heißt.");
  if (!/^\S+@\S+\.\S+$/.test(email)) return (error.value = "Gib deine E-Mail-Adresse ein.");
  if (isNew && form.password.length < MIN_PASSWORD_LENGTH)
    return (error.value = `Das Passwort braucht mindestens ${MIN_PASSWORD_LENGTH} Zeichen.`);
  if (!form.password) return (error.value = "Gib dein Passwort ein.");
  busy.value = true;
  try {
    if (isNew) await register({ name, email, password: form.password });
    else await signIn({ email, password: form.password });
    await navigateTo(nextPath(route.query.next));
  } catch (e) {
    error.value =
      {
        401: "E-Mail-Adresse oder Passwort stimmt nicht.",
        422: "Zu dieser E-Mail-Adresse gibt es schon ein Konto. Melde dich an.",
        429: "Zu viele Versuche. Warte kurz und versuch es noch einmal.",
      }[errorStatus(e) ?? 0] ?? "Das hat nicht geklappt. Versuch es noch einmal.";
  } finally {
    busy.value = false;
  }
}

useHead({ title: "Anmelden · zuhause" });
</script>

<template>
  <div>
    <AppHeader />
    <main class="page">
      <h1>Passt das bei dir?</h1>
      <p class="lead">
        Zeichne deine Räume, stell Möbel mit echten Maßen hinein und sieh sofort, ob sie passen.
      </p>
      <ToggleGroup
        v-model="modeModel"
        :options="modes"
        type="single"
        aria-label="Anmelden oder Konto anlegen"
        class="switch modes"
      />
      <form class="form" novalidate @submit.prevent="submit">
        <Field v-if="mode === 'register'" label="Name">
          <Input v-model="form.name" autocomplete="name" :maxlength="100" />
        </Field>
        <Field label="E-Mail-Adresse">
          <Input v-model="form.email" type="email" autocomplete="email" />
        </Field>
        <Field label="Passwort">
          <Input
            v-model="form.password"
            type="password"
            :autocomplete="mode === 'register' ? 'new-password' : 'current-password'"
          />
        </Field>
        <p v-if="mode === 'register'" class="note">
          Mindestens {{ MIN_PASSWORD_LENGTH }} Zeichen. Merk es dir gut: Es lässt sich noch nicht
          per E-Mail zurücksetzen.
        </p>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <Button type="submit" class="primary" :loading="busy">{{
          mode === "register" ? "Konto anlegen" : "Anmelden"
        }}</Button>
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
  margin: 0.75rem 0 2.5rem;
  font-size: 1.125rem;
  color: var(--ink-soft);
}
.modes {
  display: flex;
}
.modes :deep(.akaza-toggle-group-item) {
  flex: 1;
  min-height: 2.5rem;
  font-size: 0.9375rem;
}
.form {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 1.5rem;
  background: var(--paper);
  border: var(--rule-thin);
  border-top: 0;
}
.note {
  margin: -0.5rem 0 0;
  font-size: 0.8125rem;
  color: var(--ink-soft);
}
.error {
  margin: 0;
  padding: 0.5rem 0.6rem;
  border: 2px solid var(--ink);
  font-weight: 500;
}
</style>
