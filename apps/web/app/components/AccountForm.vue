<script setup lang="ts">
import { MIN_PASSWORD_LENGTH } from "@zuhause/core";

/** Signing in, or creating an account with the token of an invitation. */
const props = defineProps<{ invitation?: string }>();
const route = useRoute();
const { register, signIn } = useSession();

const form = reactive({ name: "", email: "", password: "" });
const error = ref<string>();
const busy = ref(false);

async function submit() {
  const [name, email] = [form.name.trim(), form.email.trim()];
  error.value = undefined;
  if (props.invitation && !name) return (error.value = "Sag uns, wie du heißt.");
  if (!/^\S+@\S+\.\S+$/.test(email)) return (error.value = "Gib deine E-Mail-Adresse ein.");
  if (props.invitation && form.password.length < MIN_PASSWORD_LENGTH)
    return (error.value = `Das Passwort braucht mindestens ${MIN_PASSWORD_LENGTH} Zeichen.`);
  if (!form.password) return (error.value = "Gib dein Passwort ein.");
  busy.value = true;
  try {
    if (props.invitation)
      await register({ name, email, password: form.password }, props.invitation);
    else await signIn({ email, password: form.password });
    await navigateTo(nextPath(route.query.next));
  } catch (e) {
    error.value =
      {
        401: "E-Mail-Adresse oder Passwort stimmt nicht.",
        403: "Diese Einladung gilt nicht mehr. Bitte um eine neue.",
        422: "Zu dieser E-Mail-Adresse gibt es schon ein Konto. Melde dich an.",
        429: "Zu viele Versuche. Warte kurz und versuch es noch einmal.",
      }[errorStatus(e) ?? 0] ?? "Das hat nicht geklappt. Versuch es noch einmal.";
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <form class="form" novalidate @submit.prevent="submit">
    <Field v-if="invitation" label="Name">
      <Input v-model="form.name" autocomplete="name" :maxlength="100" />
    </Field>
    <Field label="E-Mail-Adresse">
      <Input v-model="form.email" type="email" autocomplete="email" />
    </Field>
    <Field label="Passwort">
      <Input
        v-model="form.password"
        type="password"
        :autocomplete="invitation ? 'new-password' : 'current-password'"
      />
    </Field>
    <p v-if="invitation" class="note">
      Mindestens {{ MIN_PASSWORD_LENGTH }} Zeichen. Merk es dir gut: Es lässt sich noch nicht per
      E-Mail zurücksetzen.
    </p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <Button type="submit" class="primary" :loading="busy">{{
      invitation ? "Konto anlegen" : "Anmelden"
    }}</Button>
  </form>
</template>

<style scoped>
.form {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 1.5rem;
  background: var(--paper);
  border: var(--rule-thin);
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
