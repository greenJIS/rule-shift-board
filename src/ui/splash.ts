export class BootSplash {
  private el: HTMLElement;

  constructor(parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'boot-splash';
    this.el.setAttribute('role', 'status');
    this.el.setAttribute('aria-label', 'Loading Rule-Shift Board');
    this.el.innerHTML = `
      <div class="splash-grid" aria-hidden="true">
        <div class="splash-chip" style="background:#0ea5e9"></div>
        <div class="splash-chip" style="background:#8b5cf6"></div>
        <div class="splash-chip" style="background:#f59e0b"></div>
        <div class="splash-chip" style="background:#ec4899"></div>
      </div>
      <h1 class="splash-title">RULE-SHIFT BOARD</h1>
      <div class="splash-track"><div class="splash-fill"></div></div>
      <div class="splash-sub">INITIALIZING SOLVER &amp; PHYSICS</div>
    `;
    parent.appendChild(this.el);
  }

  async dismiss(minDisplayMs = 420): Promise<void> {
    const start = performance.now();
    try {
      if (document.fonts && document.fonts.ready) {
        await Promise.race([
          document.fonts.ready,
          new Promise<void>((r) => setTimeout(r, 1200)),
        ]);
      }
    } catch {
      // Fonts fallback safely
    }
    const elapsed = performance.now() - start;
    if (elapsed < minDisplayMs) {
      await new Promise<void>((r) => setTimeout(r, minDisplayMs - elapsed));
    }
    this.el.classList.add('hidden');
    setTimeout(() => this.el.remove(), 260);
  }
}
