<script setup lang="ts">
// The outcome mark: <Outcome>pass</Outcome>. Each outcome has its own shape as
// well as its own color, so the marks read without color too.
import { computed, useSlots } from 'vue';

type OutcomeName = 'pass' | 'fail' | 'unknown' | 'not_assessed' | 'not_applicable';
const NAMES: readonly string[] = ['pass', 'fail', 'unknown', 'not_assessed', 'not_applicable'];

const props = defineProps<{ of?: OutcomeName }>();
const slots = useSlots();

const name = computed(() => {
  if (props.of !== undefined) return props.of;
  const text = slots['default']?.()[0]?.children;
  return typeof text === 'string' && NAMES.includes(text.trim()) ? text.trim() : 'not_applicable';
});
</script>

<template>
  <span :class="['outcome', `outcome-${name}`]"
    ><span class="outcome-mark" aria-hidden="true" /><slot>{{ name }}</slot></span
  >
</template>
