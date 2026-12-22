import { announce } from './ui';

const RESET_MS = 2000;

async function writeClipboard(text: string): Promise<void> {
  if (navigator.clipboard !== undefined && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }
  // Fallback for plain-http previews, where the Clipboard API is unavailable.
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.append(area);
  area.select();
  const ok = document.execCommand('copy');
  area.remove();
  if (!ok) throw new Error('copy failed');
}

/** The text of a code block, without lines marked as not to be copied. */
function codeText(pre: HTMLElement): string {
  const clone = pre.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('.vp-copy-ignore, .diff.remove').forEach((node) => {
    node.remove();
  });
  return (clone.textContent ?? '').replace(/\n$/, '');
}

/**
 * Makes the copy buttons VitePress renders on every code block work. One
 * delegated listener covers every page, including ones navigated to later.
 */
export function installCopyCode(): void {
  const timers = new WeakMap<HTMLElement, number>();
  document.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const button = target.closest<HTMLButtonElement>('div[class*="language-"] > button.copy');
    const pre = button?.parentElement?.querySelector('pre');
    if (button === null || button === undefined || pre === null || pre === undefined) return;

    writeClipboard(codeText(pre)).then(
      () => {
        button.classList.add('copied');
        button.title = 'Copied';
        announce('Code copied to clipboard');
        window.clearTimeout(timers.get(button));
        timers.set(
          button,
          window.setTimeout(() => {
            button.classList.remove('copied');
            button.title = 'Copy code';
          }, RESET_MS),
        );
      },
      () => {
        announce('Copying failed. Select the code and copy it by hand.');
      },
    );
  });
}

/** Copies one string, for buttons outside code blocks. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await writeClipboard(text);
    return true;
  } catch {
    return false;
  }
}
