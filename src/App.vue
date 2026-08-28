<script setup vapor lang="ts">
import { ref } from "vue";

const count = ref(0);
const label = ref("hmr-marker-v1");
</script>

<template>
  <main>
    <h1 data-testid="label">{{ label }}</h1>
    <p data-testid="count">count: {{ count }}</p>
    <button type="button" data-testid="inc" @click="count++">inc</button>
    <input data-testid="search" v-model="label" />
  </main>
</template>
