<script setup lang="ts">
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
      <AccountForm />
      <p class="hint">Noch kein Konto? Dafür brauchst du eine Einladung.</p>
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
.hint {
  margin: 1rem 0 0;
  color: var(--ink-soft);
}
</style>
