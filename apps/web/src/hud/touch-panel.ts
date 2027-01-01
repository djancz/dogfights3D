import { CALLS, type Call } from '@df3d/net';
import type { TouchView } from '../game/touch-view.ts';
import { t } from '../i18n.ts';
import { LEVER_END, type Part, type Touch } from '../input/touch.ts';
import { CALL_TEXTS } from './calls.ts';
import { iconMarkup, type Icon } from './icons.ts';
import { WHOLE, type Room } from './room.ts';
import { BUTTON_NAMES } from './touch-names.ts';

/** Every button has a place of its own, so none moves when another one comes or goes. */
const BUTTONS = [
  ...(['fire', 'drop', 'zoom', 'track', 'decoy', 'cycle'] as const),
  ...(['pause', 'copilot', 'view', 'scores', 'fast', 'finish', 'jump'] as const),
  ...(['gear', 'flaps', 'brakes'] as const),
] satisfies readonly Part[];
type Button = (typeof BUTTONS)[number];

/** Height of a line of buttons in the upper right corner. */
const LINE = 52;
const SECOND_LINE: readonly Part[] = ['gear', 'flaps', 'brakes'];

const make = <K extends keyof HTMLElementTagNameMap>(
  parent: HTMLElement,
  tag: K,
  className: string,
): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  e.className = className;
  parent.append(e);
  return e;
};

const setText = (e: HTMLElement, s: string): void => {
  if (e.textContent !== s) e.textContent = s;
};

/** The buttons for fingers over the picture. It hands every finger to `Touch` and draws the answer. */
export class TouchPanel {
  shown: ReadonlySet<Part> = new Set();
  private readonly layer: HTMLElement;
  private readonly touch: Touch;
  private readonly buttons = new Map<Button, HTMLButtonElement>();
  private readonly signs = new Map<Button, Icon>();
  private readonly lever: HTMLElement;
  private readonly base: HTMLElement;
  private readonly calls: HTMLElement;
  private readonly down = new Map<number, Element>();
  /** What the lever shows; the page is touched only when that changes. */
  private stands = '';
  private edges = { left: 0, right: 0, top: 0, bottom: 0 };

  constructor(layer: HTMLElement, touch: Touch, say: (call: Call) => void) {
    this.layer = layer;
    this.touch = touch;
    layer.replaceChildren();
    this.base = make(layer, 'div', 'stick');
    make(this.base, 'div', 'knob');
    this.lever = make(layer, 'div', 'lever');
    this.lever.dataset['part'] = 'throttle';
    this.lever.setAttribute('role', 'slider');
    make(this.lever, 'div', 'way');
    make(this.lever, 'div', 'grip');
    for (const b of BUTTONS) {
      const e = make(layer, 'button', `key ${b}`);
      e.type = 'button';
      e.tabIndex = -1;
      e.dataset['part'] = b;
      make(e, 'span', 'sign');
      make(e, 'small', '');
      this.buttons.set(b, e);
      if (b === 'fast') setText(e.querySelector('.sign')!, '4×');
      else if (b !== 'drop') this.sign(b, b);
    }
    this.calls = make(layer, 'div', 'calls');
    for (const c of CALLS) {
      const e = make(this.calls, 'button', '');
      e.type = 'button';
      e.tabIndex = -1;
      e.dataset['call'] = c;
    }
    layer.hidden = true;

    layer.addEventListener('pointerdown', (e) => {
      const at = e.target as Element;
      const call = CALLS.find((c) => c === at.closest<HTMLElement>('[data-call]')?.dataset['call']);
      if (call) {
        say(call);
        touch.latched.delete('scores');
        return;
      }
      const button = at.closest<HTMLElement>('[data-part]');
      const half = e.clientX < layer.clientWidth / 2 ? 'steer' : 'look';
      const part = (button?.dataset['part'] ?? half) as Part;
      if (button) {
        button.classList.add('down');
        this.down.set(e.pointerId, button);
      }
      touch.down(e.pointerId, part, e.clientX, e.clientY, e.timeStamp);
    });
    window.addEventListener('pointermove', (e) =>
      touch.move(e.pointerId, e.clientX, e.clientY, e.timeStamp),
    );
    for (const end of ['pointerup', 'pointercancel'] as const)
      window.addEventListener(end, (e) => {
        touch.up(e.pointerId);
        this.release(e.pointerId);
      });
    // Else Safari enlarges the page after two taps, or goes back a page from its edge.
    for (const name of ['touchstart', 'touchmove'] as const)
      layer.addEventListener(name, (e) => e.cancelable && e.preventDefault(), { passive: false });
    layer.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** The player flies with fingers, or no longer does. */
  show(on: boolean): void {
    if (this.on === on) return;
    this.layer.hidden = !on;
    this.touch.clear();
    this.touch.latched.delete('scores');
    for (const id of [...this.down.keys()]) this.release(id);
    if (!on) return;
    this.measure();
    // The language may have changed since the last time.
    this.lever.setAttribute('aria-label', t('Throttle'));
    for (const [b, e] of this.buttons)
      e.setAttribute('aria-label', t(BUTTON_NAMES[b === 'drop' ? 'bomb' : b]));
    this.calls.childNodes.forEach((e, i) => setText(e as HTMLElement, t(CALL_TEXTS[CALLS[i]!])));
  }

  /** Without a view the player only watches. */
  update(v: TouchView | null): void {
    if (!this.on) return;
    const shown: ReadonlySet<Part> = v?.shown ?? new Set<Part>(['pause']);
    this.shown = shown;
    const asks = shown.has('scores') && this.touch.latched.has('scores');
    for (const [b, e] of this.buttons) {
      const lit = v?.lit.has(b) ?? false;
      if (e.hidden === shown.has(b)) e.hidden = !e.hidden;
      if (e.classList.contains('lit') === lit && e.ariaPressed) continue;
      e.classList.toggle('lit', lit);
      e.setAttribute('aria-pressed', String(lit));
    }
    // Time does not begin to run faster again by itself.
    if (!shown.has('fast')) this.touch.latched.delete('fast');
    this.layer.classList.toggle('asks', asks);
    this.lever.hidden = !shown.has('throttle');
    const s = this.touch.stick();
    this.base.hidden = !s;
    if (s) {
      this.base.style.transform = `translate(${s.x}px, ${s.y}px)`;
      (this.base.firstChild as HTMLElement).style.transform = `translate(${s.dx}px, ${s.dy}px)`;
    }
    if (!v) return;
    this.sign('drop', v.load);
    this.sign('gear', v.hook ? 'hook' : 'gear');
    this.note('fire', v.rounds);
    this.buttons.get('fire')!.classList.toggle('dry', v.dry);
    this.note('drop', v.left);
    this.note('decoy', v.decoys);
    const most = v.emergency ? LEVER_END : 1;
    const stands = `${v.lever} ${most} ${v.lit.has('throttle')}`;
    if (stands === this.stands) return;
    this.stands = stands;
    this.lever.style.setProperty('--at', (v.lever / most).toFixed(3));
    this.lever.style.setProperty('--full', (1 / most).toFixed(3));
    this.lever.classList.toggle('forced', v.lit.has('throttle'));
    this.lever.setAttribute('aria-valuenow', String(Math.round(Math.min(1, v.lever) * 100)));
  }

  /** Fingers fly now. */
  get on(): boolean {
    return !this.layer.hidden;
  }

  /** Where the display may write. */
  get room(): Room {
    if (!this.on) return WHOLE;
    const lines = SECOND_LINE.some((b) => this.shown.has(b)) ? 2 : 1;
    return { ...this.edges, touch: true, under: this.edges.top + lines * LINE + 18 };
  }

  /** Reads what the camera and the system take away, and the size of the lever. */
  measure(): void {
    if (!this.on) return;
    const { top, bottom } = this.lever.getBoundingClientRect();
    if (bottom > top) this.touch.span = { top, bottom };
    const style = getComputedStyle(this.layer);
    const side = (name: 'Left' | 'Right' | 'Top' | 'Bottom'): number =>
      parseFloat(style[`padding${name}`]) || 0;
    this.edges = {
      left: side('Left'),
      right: side('Right'),
      top: side('Top'),
      bottom: side('Bottom'),
    };
  }

  private release(id: number): void {
    const e = this.down.get(id);
    this.down.delete(id);
    if (e && ![...this.down.values()].includes(e)) e.classList.remove('down');
  }

  private note(b: Button, s: string): void {
    setText(this.buttons.get(b)!.lastElementChild as HTMLElement, s);
  }

  private sign(b: Button, icon: Icon): void {
    if (this.signs.get(b) === icon) return;
    this.signs.set(b, icon);
    this.buttons.get(b)!.querySelector('.sign')!.innerHTML = iconMarkup(icon);
  }
}
