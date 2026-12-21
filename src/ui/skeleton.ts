export class RouteSkeleton {
  private el: HTMLElement;
  private labelEl: HTMLElement;

  constructor(parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'route-skeleton';
    this.el.setAttribute('aria-hidden', 'true');
    this.el.innerHTML = `
      <div class="skeleton-card">
        <div class="skeleton-grid">
          <div class="skeleton-cell"></div>
          <div class="skeleton-cell"></div>
          <div class="skeleton-cell"></div>
          <div class="skeleton-cell"></div>
          <div class="skeleton-cell"></div>
          <div class="skeleton-cell"></div>
          <div class="skeleton-cell"></div>
          <div class="skeleton-cell"></div>
          <div class="skeleton-cell"></div>
        </div>
        <div class="skeleton-label">LOADING BOARD...</div>
      </div>
    `;
    this.labelEl = this.el.querySelector('.skeleton-label')!;
    parent.appendChild(this.el);
  }

  show(label = 'LOADING BOARD...'): void {
    this.labelEl.textContent = label;
    this.el.setAttribute('aria-hidden', 'false');
    this.el.classList.add('visible');
  }

  hide(): void {
    this.el.classList.remove('visible');
    this.el.setAttribute('aria-hidden', 'true');
  }
}
