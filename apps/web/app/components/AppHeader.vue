<script setup lang="ts">
/** Top bar of the overview pages: the brand block and the two places, ruled into cells. */
</script>

<template>
  <header class="app-header">
    <NuxtLink to="/" class="brand display" aria-label="zuhause, Startseite">zuhause</NuxtLink>
    <nav aria-label="Hauptnavigation">
      <NuxtLink to="/" class="cell" exact-active-class="current">Wohnungen</NuxtLink>
      <NuxtLink to="/catalog" class="cell" active-class="current">Katalog</NuxtLink>
    </nav>
  </header>
</template>

<style scoped>
.app-header {
  display: flex;
  align-items: stretch;
  height: 4rem;
  background: var(--paper);
  border-bottom: var(--rule-heavy);
}
.brand {
  display: flex;
  align-items: center;
  padding: 0 1.5rem;
  background: var(--ink);
  color: var(--paper);
  font-size: 1.625rem;
  text-decoration: none;
  letter-spacing: -0.01em;
}
nav {
  display: flex;
}
.cell {
  display: flex;
  align-items: center;
  padding: 0 1.25rem;
  font-size: 0.9375rem;
  font-weight: 500;
  text-decoration: none;
  border-right: var(--rule-thin);
}
.cell:hover:not(.current) {
  background: var(--ground);
}
.cell.current {
  font-weight: 600;
  text-decoration: underline;
  text-decoration-color: var(--ink);
  text-decoration-thickness: 3px;
  text-underline-offset: 0.45em;
}
@media (max-width: 560px) {
  .brand {
    padding: 0 1rem;
  }
  .cell {
    padding: 0 0.9rem;
  }
}
</style>
