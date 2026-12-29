import { describe, it, expect, beforeEach } from 'vitest';
import { getUiPrefs, UI_PREFS_DEFAULTS } from './uiPrefs';

beforeEach(() => localStorage.clear());

describe('getUiPrefs', () => {
  it('sin nada guardado devuelve los valores por defecto', () => {
    expect(getUiPrefs()).toEqual(UI_PREFS_DEFAULTS);
  });

  it('acepta colores hexadecimales validos', () => {
    localStorage.setItem('uiPrefs', JSON.stringify({ bg: '#112233', text: '#fff', fontScale: 1.2 }));
    expect(getUiPrefs()).toEqual({ bg: '#112233', text: '#fff', fontScale: 1.2 });
  });

  it('un color que no es color vuelve al de fabrica: aplicado tal cual dejaba la pantalla ilegible', () => {
    localStorage.setItem('uiPrefs', JSON.stringify({ bg: 'rojo', text: '#zzz', fontScale: 1 }));
    const p = getUiPrefs();
    expect(p.bg).toBe(UI_PREFS_DEFAULTS.bg);
    expect(p.text).toBe(UI_PREFS_DEFAULTS.text);
  });

  it('un valor de otro tipo (numero, null, texto con comillas) tambien', () => {
    localStorage.setItem('uiPrefs', JSON.stringify({ bg: 5, text: null, fontScale: 'grande' }));
    expect(getUiPrefs()).toEqual(UI_PREFS_DEFAULTS);
    localStorage.setItem('uiPrefs', JSON.stringify({ bg: '#000;} body{display:none', text: 'url(x)' }));
    expect(getUiPrefs()).toEqual(UI_PREFS_DEFAULTS);
  });
});
