import { ref } from 'vue';

/** Whether the search dialog is open. */
export const searchOpen = ref(false);

/** Whether the navigation drawer is open (small screens). */
export const menuOpen = ref(false);

/** Text read out by the polite live region in the layout. */
export const announcement = ref('');

export function announce(message: string): void {
  // Clear first so repeating the same message is announced again.
  announcement.value = '';
  window.setTimeout(() => {
    announcement.value = message;
  }, 50);
}
