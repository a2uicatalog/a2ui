// lit's styleMap writes a style="" attribute on first render, which the page's Content-Security-Policy refuses. This stands in for it
// (build_bundle.sh aliases it) and only ever sets properties through the style object, which the policy allows.
import { noChange } from 'lit';
import { directive, Directive } from 'lit/directive.js';

class CssomStyleMap extends Directive {
  render() {
    return noChange;
  }

  update(part, [info]) {
    const { style } = part.element;
    const next = new Set(Object.keys(info).filter((k) => info[k] != null));
    for (const k of this.set ?? []) if (!next.has(k)) { if (k.includes('-')) style.removeProperty(k); else style[k] = ''; }
    for (const k of next) { if (k.includes('-')) style.setProperty(k, info[k]); else style[k] = info[k]; }
    this.set = next;
    return noChange;
  }
}

export const styleMap = directive(CssomStyleMap);
