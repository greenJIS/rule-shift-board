export interface PillOption<T extends string> {
  value: T;
  text: string;
}

export function attachPillGlider(container: HTMLElement): () => void {
  let glider = container.querySelector(':scope > .pill-glider') as HTMLElement | null;
  if (!glider) {
    glider = document.createElement('span');
    glider.className = 'pill-glider';
    glider.setAttribute('aria-hidden', 'true');
    container.prepend(glider);
  }

  let initialized = false;
  const sync = () => {
    const active = container.querySelector(':scope > .active') as HTMLElement | null;
    if (!active || !glider) return;
    const w = active.offsetWidth;
    const h = active.offsetHeight;
    if (w === 0 || h === 0) return;
    if (!initialized) {
      glider.style.transition = 'none';
    }
    container.classList.add('has-glider');
    glider.style.width = `${w}px`;
    glider.style.height = `${h}px`;
    glider.style.transform = `translate3d(${active.offsetLeft}px, ${active.offsetTop}px, 0)`;
    if (!initialized) {
      void glider.offsetWidth;
      glider.style.transition = '';
      initialized = true;
    }
  };

  requestAnimationFrame(sync);
  return sync;
}

export function createAnimatedPillGroup<T extends string>(opts: {
  className: string;
  options: readonly PillOption<T>[];
  current: T;
  buttonClass?: string;
  autofocusValue?: T;
  role?: string;
  ariaLabel?: string;
  onChange: (val: T) => void;
}): { el: HTMLElement; sync: () => void } {
  const container = document.createElement('div');
  container.className = opts.className;
  if (opts.role) container.setAttribute('role', opts.role);
  if (opts.ariaLabel) container.setAttribute('aria-label', opts.ariaLabel);

  const btnCls = opts.buttonClass ?? 'seg-btn';
  const buttons: { value: T; el: HTMLButtonElement }[] = [];

  for (const opt of opts.options) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `${btnCls}${opts.current === opt.value ? ' active' : ''}`;
    b.textContent = opt.text;
    if (opts.autofocusValue === opt.value) b.autofocus = true;
    b.addEventListener('click', () => {
      buttons.forEach((item) => item.el.classList.toggle('active', item.value === opt.value));
      sync();
      opts.onChange(opt.value);
    });
    buttons.push({ value: opt.value, el: b });
    container.appendChild(b);
  }

  const sync = attachPillGlider(container);
  return { el: container, sync };
}
