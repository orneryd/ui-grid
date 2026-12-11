import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { UIGridTemplate } from './grid-template';

// happy-dom does not upgrade customized built-ins declared in parsed markup
// (`<template is="ui-grid-template">`) and does not run connectedCallback for
// `document.createElement('template', { is })`, so templates are constructed
// directly, which is also valid in browsers for a registered customized built-in.
const flushMutations = () => new Promise<void>((resolve) => setTimeout(resolve, 20));

function defineTemplate(attributes: Record<string, string>, markup: string): UIGridTemplate {
  const template = new UIGridTemplate();
  for (const [name, value] of Object.entries(attributes)) template.setAttribute(name, value);
  template.innerHTML = markup;
  document.body.append(template);
  return template;
}

function renderInstance(tagName: string, attributes: Record<string, string> = {}): HTMLElement {
  const element = document.createElement(tagName);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  document.body.append(element);
  return element;
}

describe('ui-grid-template registration', () => {
  beforeEach(() => {
    UIGridTemplate.define();
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('registers a customized built-in template element idempotently', () => {
    expect(customElements.get(UIGridTemplate.TAG)).toBe(UIGridTemplate);
    expect(UIGridTemplate.TAG).toBe('ui-grid-template');
    expect(() => UIGridTemplate.define()).not.toThrow();
    expect(customElements.get(UIGridTemplate.TAG)).toBe(UIGridTemplate);
  });

  it('registers the component named by the name attribute into an open shadow root', () => {
    defineTemplate({ name: 'gtpl-badge' }, '<span class="badge">x</span>');
    const definition = customElements.get('gtpl-badge');
    expect(definition).toBeTypeOf('function');
    const badge = renderInstance('gtpl-badge');
    expect(badge).toBeInstanceOf(definition!);
    expect(badge.shadowRoot).not.toBeNull();
    expect(badge.shadowRoot!.mode).toBe('open');
    expect(badge.shadowRoot!.querySelector('.badge')!.textContent).toBe('x');
  });

  it('falls back to the id attribute for the component name', () => {
    defineTemplate({ id: 'gtpl-from-id' }, '<b>${this.value}</b>');
    expect(renderInstance('gtpl-from-id', { value: 'v' }).shadowRoot!.textContent).toBe('v');
  });

  it('refuses to connect without a name or an id', () => {
    const template = new UIGridTemplate();
    template.innerHTML = '<b>orphan</b>';
    expect(() => document.body.append(template)).toThrow(/requires a "name" or "id"/);
  });

  it('keeps the first registration when another template reuses the name', () => {
    defineTemplate({ name: 'gtpl-dup' }, '<b>first</b>');
    defineTemplate({ name: 'gtpl-dup' }, '<b>second</b>');
    expect(renderInstance('gtpl-dup').shadowRoot!.textContent).toBe('first');
  });

  it('leaves a component that other code already registered untouched', () => {
    class PlainBadge extends HTMLElement {}
    customElements.define('gtpl-own', PlainBadge);
    expect(() => defineTemplate({ name: 'gtpl-own' }, '<b>template</b>')).not.toThrow();
    const badge = renderInstance('gtpl-own');
    expect(badge).toBeInstanceOf(PlainBadge);
    expect(badge.shadowRoot).toBeNull();
  });

  it('surfaces an invalid component name as a DOMException', () => {
    expect(() => defineTemplate({ name: 'GT Badge' }, '<b>x</b>')).toThrow(
      /not a valid custom element name/
    );
  });
});

describe('ui-grid-template interpolation', () => {
  beforeEach(() => {
    UIGridTemplate.define();
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('interpolates both binding syntaxes in text and in attributes', () => {
    defineTemplate(
      { name: 'gtpl-both' },
      '<span class="badge badge-${this.status}" data-label="{{ status }}">${this.status} / {{status}}</span>'
    );
    const span = renderInstance('gtpl-both', { status: 'active' }).shadowRoot!.querySelector('span')!;
    expect(span.className).toBe('badge badge-active');
    expect(span.getAttribute('data-label')).toBe('active');
    expect(span.textContent).toBe('active / active');
  });

  it('accepts the props. prefix', () => {
    defineTemplate({ name: 'gtpl-props' }, '<i>${props.status}</i>');
    expect(renderInstance('gtpl-props', { status: 'open' }).shadowRoot!.textContent).toBe('open');
  });

  it('applies template default attributes and lets instance attributes win', () => {
    defineTemplate(
      { name: 'gtpl-defaults', status: 'unknown', tone: 'muted' },
      '<i>${this.status}-${this.tone}</i>'
    );
    expect(renderInstance('gtpl-defaults').shadowRoot!.textContent).toBe('unknown-muted');
    expect(renderInstance('gtpl-defaults', { tone: 'loud' }).shadowRoot!.textContent).toBe('unknown-loud');
  });

  it('restores the template default when an instance attribute is removed', async () => {
    defineTemplate({ name: 'gtpl-fallback', status: 'unknown' }, '<i>${this.status}</i>');
    const badge = renderInstance('gtpl-fallback', { status: 'active' });
    expect(badge.shadowRoot!.textContent).toBe('active');
    badge.removeAttribute('status');
    await flushMutations();
    expect(badge.shadowRoot!.textContent).toBe('unknown');
  });

  it('treats interpolated values as text in content and attributes', () => {
    defineTemplate({ name: 'gtpl-escape' }, '<span title="${this.label}">${this.body}</span>');
    const quoted = renderInstance('gtpl-escape', { label: 'plain" data-injected="yes' });
    const span = quoted.shadowRoot!.querySelector('span')!;
    expect(span.getAttribute('title')).toBe('plain" data-injected="yes');
    expect(span.hasAttribute('data-injected')).toBe(false);
    const markup = renderInstance('gtpl-escape', { body: '<b>bold</b>' });
    expect(markup.shadowRoot!.querySelector('b')).toBeNull();
    expect(markup.shadowRoot!.querySelector('span')!.textContent).toBe('<b>bold</b>');
    defineTemplate({ name: 'gtpl-unquoted' }, '<div title=${this.label}></div>');
    const unquoted = renderInstance('gtpl-unquoted', { label: 'plain data-injected=yes' });
    const div = unquoted.shadowRoot!.querySelector('div')!;
    expect(div.getAttribute('title')).toBe('plain data-injected=yes');
    expect(div.hasAttribute('data-injected')).toBe(false);
    const literal = renderInstance('gtpl-escape', { body: '{{unresolved}}' });
    expect(literal.shadowRoot!.querySelector('span')!.textContent).toBe('{{unresolved}}');
  });

  it('preserves interpolated whitespace in style text', () => {
    defineTemplate({ name: 'gtpl-style-value' }, '<style>:host { font-family: ${this.font}; }</style>');
    const component = renderInstance('gtpl-style-value', { font: 'Open Sans' });
    expect(component.shadowRoot!.querySelector('style')!.textContent).toContain('Open Sans');
    component.setAttribute('font', '</style><img src=x>');
    return flushMutations().then(() => {
      expect(component.shadowRoot!.querySelector('img')).toBeNull();
      expect(component.shadowRoot!.querySelector('style')!.textContent).toContain('</style><img src=x>');
    });
  });

  it('preserves literal marker-like values and template text', () => {
    defineTemplate({ name: 'gtpl-marker' }, '<i>__UI_GRID_BINDING_0__ ${this.value} {{other}}</i>');
    const component = renderInstance('gtpl-marker', { value: '__UI_GRID_BINDING__1__', other: 'OK' });
    expect(component.shadowRoot!.textContent).toBe('__UI_GRID_BINDING_0__ __UI_GRID_BINDING__1__ OK');
  });

  it('keeps style blocks and their document order inside the shadow root', () => {
    defineTemplate(
      { name: 'gtpl-styled' },
      '<style>.badge{color:red}</style><span class="badge">x</span><span class="badge">y</span>'
    );
    const root = renderInstance('gtpl-styled').shadowRoot!;
    expect(root.querySelector('style')!.textContent).toBe('.badge{color:red}');
    expect(Array.from(root.children).map((child) => child.tagName)).toEqual(['STYLE', 'SPAN', 'SPAN']);
  });
});

describe('ui-grid-template lifecycle', () => {
  beforeEach(() => {
    UIGridTemplate.define();
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('re-renders in place on attribute changes without duplicating content', async () => {
    defineTemplate({ name: 'gtpl-live' }, '<i>${this.value}</i>');
    const badge = renderInstance('gtpl-live', { value: 'one' });
    badge.setAttribute('value', 'two');
    await flushMutations();
    expect(badge.shadowRoot!.querySelectorAll('i')).toHaveLength(1);
    expect(badge.shadowRoot!.textContent).toBe('two');
  });

  it('renders attributes that were set before connection', () => {
    defineTemplate({ name: 'gtpl-preconnect' }, '<i>${this.value}</i>');
    const badge = document.createElement('gtpl-preconnect');
    expect(badge.shadowRoot).not.toBeNull();
    expect(badge.shadowRoot!.innerHTML).toBe('');
    badge.setAttribute('value', 'ready');
    document.body.append(badge);
    expect(badge.shadowRoot!.textContent).toBe('ready');
  });

  it('stops re-rendering while detached and catches up on reconnect', async () => {
    defineTemplate({ name: 'gtpl-detached' }, '<i>${this.value}</i>');
    const badge = renderInstance('gtpl-detached', { value: 'one' });
    badge.remove();
    badge.setAttribute('value', 'while-detached');
    await flushMutations();
    expect(badge.shadowRoot!.textContent).toBe('one');
    document.body.append(badge);
    expect(badge.shadowRoot!.textContent).toBe('while-detached');
  });

  it('composes nested template components and forwards interpolated attributes', async () => {
    defineTemplate({ name: 'gtpl-inner' }, '<i class="inner">${this.value}</i>');
    defineTemplate({ name: 'gtpl-outer' }, '<div class="outer"><gtpl-inner value="{{value}}"></gtpl-inner></div>');
    const outer = renderInstance('gtpl-outer', { value: '42' });
    const inner = outer.shadowRoot!.querySelector<HTMLElement>('gtpl-inner')!;
    expect(inner.getAttribute('value')).toBe('42');
    expect(inner.shadowRoot!.textContent).toBe('42');
    outer.setAttribute('value', '43');
    await flushMutations();
    const updated = outer.shadowRoot!.querySelector<HTMLElement>('gtpl-inner')!;
    expect(updated.getAttribute('value')).toBe('43');
    expect(updated.shadowRoot!.textContent).toBe('43');
  });
});
