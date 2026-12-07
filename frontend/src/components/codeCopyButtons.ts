const COPY_ICON = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" width="12" height="12"><rect x="5" y="5" width="8" height="8" rx="1.5"/><path d="M3 10.5V3.5A1.5 1.5 0 014.5 2h7"/></svg>';
const CHECK_ICON = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" width="12" height="12"><path stroke-linecap="round" stroke-linejoin="round" d="M3 8.5l3.5 3.5L13 4.5"/></svg>';

const BUTTON_CLASS =
  'copy-code-btn absolute top-1.5 right-1.5 flex items-center gap-1 px-1.5 py-1 rounded-md text-[10px] font-medium ' +
  'bg-slate-700/80 hover:bg-slate-600 text-slate-200 transition-colors';

/** Adds a copy button to every <pre> in container that doesn't already have one. */
export function enhanceCodeBlocks(container: HTMLElement) {
  const blocks = container.querySelectorAll<HTMLPreElement>('pre:not([data-copy-enhanced])');
  blocks.forEach(pre => {
    pre.dataset.copyEnhanced = 'true';
    pre.classList.add('relative', 'group');

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = BUTTON_CLASS;
    btn.innerHTML = `${COPY_ICON}<span>Copy</span>`;
    btn.setAttribute('aria-label', 'Copy code');

    btn.addEventListener('click', () => {
      const code = pre.querySelector('code')?.textContent ?? pre.textContent ?? '';
      void navigator.clipboard.writeText(code).then(() => {
        btn.innerHTML = `${CHECK_ICON}<span>Copied</span>`;
        setTimeout(() => {
          btn.innerHTML = `${COPY_ICON}<span>Copy</span>`;
        }, 1500);
      });
    });

    pre.appendChild(btn);
  });
}
