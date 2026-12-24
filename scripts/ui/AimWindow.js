import { MODULE_ID } from '../constants.js';
import { aimContext } from './aimView.js';

let WindowClass = null;

/** Built on first use: Foundry's application classes aren't there when tests load this file. */
function aimWindowClass() {
  if (WindowClass) return WindowClass;
  const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
  WindowClass = class AimWindow extends HandlebarsApplicationMixin(ApplicationV2) {
    static DEFAULT_OPTIONS = {
      id: 'hazarder-aim',
      classes: ['hazarder-aim'],
      window: { resizable: false, minimizable: false },
      position: { width: 356, height: 'auto' },
      actions: {
        target(_event, button) {
          this.finish({
            target: button.dataset.id,
            strike: this.aim.strikeId,
            variant: this.aim.variant,
          });
        },
        later() {
          this.finish('later');
        },
        strike(_event, button) {
          this.aim.strikeId = button.dataset.id;
          this.render();
        },
        step(_event, button) {
          this.aim.variant = Number(button.dataset.index);
          this.render();
        },
      },
    };

    static PARTS = {
      body: {
        template: `modules/${MODULE_ID}/templates/aim-window.hbs`,
        scrollable: ['.hz-aim-grid'],
      },
    };

    constructor({ heading, state, resolve, ...options }) {
      super(options);
      this.heading = heading;
      this.aim = state;
      this.resolve = resolve;
    }

    get title() {
      return this.heading;
    }

    async _prepareContext() {
      return aimContext(this.aim);
    }

    /** Hovering (or tabbing to) a tile lights up its token, to tell four goblins apart. */
    async _onRender(context, options) {
      await super._onRender(context, options);
      for (const tile of this.element.querySelectorAll('[data-action="target"]')) {
        const on = () => this.#highlight(tile.dataset.id);
        const off = () => this.#highlight(null);
        tile.addEventListener('pointerenter', on);
        tile.addEventListener('pointerleave', off);
        tile.addEventListener('focus', on);
        tile.addEventListener('blur', off);
      }
    }

    #lit = null;

    #highlight(id) {
      const token = id ? canvas.tokens?.get(id) : null;
      if (this.#lit === token) return;
      const event = new PointerEvent('pointerenter');
      this.#lit?._onHoverOut?.(event);
      this.#lit = token?.isVisible ? token : null;
      this.#lit?._onHoverIn?.(event, { hoverOutOthers: true });
    }

    finish(result) {
      const { resolve } = this;
      this.resolve = null;
      resolve?.(result);
      return this.close();
    }

    _onClose(options) {
      super._onClose(options);
      this.#highlight(null);
      this.resolve?.(null);
      this.resolve = null;
    }
  };
  return WindowClass;
}

/**
 * Ask who a hazard's Strike is aimed at. `state` is what `aimContext` takes. Resolves to
 * `{ target, strike, variant }`, to `'later'`, or to null when the window is closed.
 */
export async function pickTarget(heading, state) {
  // One at a time: a second Strike replaces the question that is still open.
  await foundry.applications.instances?.get('hazarder-aim')?.close({ animate: false });
  return new Promise((resolve) => {
    new (aimWindowClass())({ heading, state, resolve }).render({ force: true });
  });
}
