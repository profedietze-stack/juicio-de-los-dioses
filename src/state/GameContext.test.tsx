import { tribunalVacio } from '../engine/tribunal';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { GameProvider } from './GameContext';
import { useGame } from './useGame';
import { autosave, hasSavedGame } from '../engine/persistence';
import { eventPool } from '../data/dilemmas';

function Harness() {
  const { state, dispatch } = useGame();
  return (
    <>
      <button onClick={() => dispatch({ type: 'CONTINUE_GAME' })}>continue</button>
      <div data-testid="screen">{state.screen}</div>
    </>
  );
}

function renderHarness() {
  render(
    <GameProvider>
      <Harness />
    </GameProvider>,
  );
}

describe('CONTINUE_GAME resilience', () => {
  beforeEach(() => localStorage.clear());

  it('falls back to Intro when a saved dilema id no longer exists in the pool', () => {
    autosave({
      current: 1,
      tribunal: tribunalVacio(), hiddenPhilosophy: false, strictJudge: false, ateneoSelection: [],
      startTime: Date.now(),
      elapsed: 10,
      decisions: [{ text: 'x', impact: 1, philosophy: 'utilitarismo' }],
      unlocked: [],
      eventIds: [eventPool[0].id, 999999, eventPool[1].id],
    });

    renderHarness();
    fireEvent.click(screen.getByText('continue'));

    expect(screen.getByTestId('screen').textContent).toBe('intro');
    expect(hasSavedGame()).toBe(false);
  });

  it('falls back to Intro when the saved "current" index is out of range', () => {
    autosave({
      current: 5,
      tribunal: tribunalVacio(), hiddenPhilosophy: false, strictJudge: false, ateneoSelection: [],
      startTime: Date.now(),
      elapsed: 10,
      decisions: [{ text: 'x', impact: 1, philosophy: 'utilitarismo' }],
      unlocked: [],
      eventIds: [eventPool[0].id, eventPool[1].id, eventPool[2].id],
    });

    renderHarness();
    fireEvent.click(screen.getByText('continue'));

    expect(screen.getByTestId('screen').textContent).toBe('intro');
    expect(hasSavedGame()).toBe(false);
  });

  it('resumes normally when the saved game is valid', () => {
    autosave({
      current: 1,
      tribunal: tribunalVacio(), hiddenPhilosophy: false, strictJudge: false, ateneoSelection: [],
      startTime: Date.now(),
      elapsed: 10,
      decisions: [{ text: 'x', impact: 1, philosophy: 'utilitarismo' }],
      unlocked: [],
      eventIds: [eventPool[0].id, eventPool[1].id, eventPool[2].id],
    });

    renderHarness();
    fireEvent.click(screen.getByText('continue'));

    expect(screen.getByTestId('screen').textContent).toBe('event');
  });
});

describe('GO_TO_INTRO / short session length', () => {
  beforeEach(() => localStorage.clear());

  function LengthHarness() {
    const { state, dispatch } = useGame();
    return (
      <>
        <button onClick={() => dispatch({ type: 'GO_TO_INTRO', length: 14 })}>go-short</button>
        <button onClick={() => dispatch({ type: 'BEGIN_GAME' })}>begin</button>
        <div data-testid="screen">{state.screen}</div>
        <div data-testid="pending-length">{state.pendingLength}</div>
        <div data-testid="session-length">{state.sessionEvents.length}</div>
      </>
    );
  }

  it('GO_TO_INTRO stores the chosen length and navigates to Intro', () => {
    render(<GameProvider><LengthHarness /></GameProvider>);
    fireEvent.click(screen.getByText('go-short'));
    expect(screen.getByTestId('screen').textContent).toBe('intro');
    expect(screen.getByTestId('pending-length').textContent).toBe('14');
  });

  it('BEGIN_GAME after GO_TO_INTRO builds a session matching the chosen length', () => {
    render(<GameProvider><LengthHarness /></GameProvider>);
    fireEvent.click(screen.getByText('go-short'));
    fireEvent.click(screen.getByText('begin'));
    expect(screen.getByTestId('session-length').textContent).toBe('15');
  });

  it('BEGIN_GAME without going through GO_TO_INTRO uses the full 40-dilemma length', () => {
    render(<GameProvider><LengthHarness /></GameProvider>);
    fireEvent.click(screen.getByText('begin'));
    expect(screen.getByTestId('session-length').textContent).toBe('40');
  });
});

describe('GO_TO_INTRO / difficulty modes', () => {
  beforeEach(() => localStorage.clear());

  function ModesHarness() {
    const { state, dispatch } = useGame();
    return (
      <>
        <button onClick={() => dispatch({ type: 'GO_TO_INTRO', length: 40, hiddenPhilosophy: true, strictJudge: true })}>go-both</button>
        <button onClick={() => dispatch({ type: 'GO_TO_INTRO', length: 40 })}>go-none</button>
        <button onClick={() => dispatch({ type: 'BEGIN_GAME' })}>begin</button>
        <div data-testid="hidden">{String(state.hiddenPhilosophy)}</div>
        <div data-testid="strict">{String(state.strictJudge)}</div>
      </>
    );
  }

  it('GO_TO_INTRO stores both modes when requested', () => {
    render(<GameProvider><ModesHarness /></GameProvider>);
    fireEvent.click(screen.getByText('go-both'));
    expect(screen.getByTestId('hidden').textContent).toBe('true');
    expect(screen.getByTestId('strict').textContent).toBe('true');
  });

  it('GO_TO_INTRO defaults both modes to false when omitted', () => {
    render(<GameProvider><ModesHarness /></GameProvider>);
    fireEvent.click(screen.getByText('go-none'));
    expect(screen.getByTestId('hidden').textContent).toBe('false');
    expect(screen.getByTestId('strict').textContent).toBe('false');
  });

  it('BEGIN_GAME carries the chosen modes into the event screen', () => {
    render(<GameProvider><ModesHarness /></GameProvider>);
    fireEvent.click(screen.getByText('go-both'));
    fireEvent.click(screen.getByText('begin'));
    expect(screen.getByTestId('hidden').textContent).toBe('true');
    expect(screen.getByTestId('strict').textContent).toBe('true');
  });
});

describe('partida guardada: modos, Ateneo y Tribunal', () => {
  beforeEach(() => localStorage.clear());

  function Estado() {
    const { state, dispatch } = useGame();
    return (
      <>
        <button onClick={() => dispatch({ type: 'CONTINUE_GAME' })}>continue</button>
        <div data-testid="hidden">{String(state.hiddenPhilosophy)}</div>
        <div data-testid="strict">{String(state.strictJudge)}</div>
        <div data-testid="ateneo">{state.ateneoSelection.join(',')}</div>
        <div data-testid="sombra">{JSON.stringify(state.tribunal.vices)}</div>
      </>
    );
  }

  it('al retomar conserva los modos, el Ateneo elegido y lo acumulado en el Tribunal', () => {
    const t = tribunalVacio();
    t.vices.Cru = 3;
    autosave({
      current: 1, tribunal: t, hiddenPhilosophy: true, strictJudge: true, ateneoSelection: ['kant', 'mill', 'buda'],
      startTime: Date.now(), elapsed: 10,
      decisions: [{ text: 'x', impact: 1, philosophy: 'utilitarismo' }],
      unlocked: [], eventIds: [eventPool[0].id, eventPool[1].id, eventPool[2].id],
    });
    render(<GameProvider><Estado /></GameProvider>);
    fireEvent.click(screen.getByText('continue'));
    expect(screen.getByTestId('hidden').textContent).toBe('true');
    expect(screen.getByTestId('strict').textContent).toBe('true');
    expect(screen.getByTestId('ateneo').textContent).toBe('kant,mill,buda');
    expect(JSON.parse(screen.getByTestId('sombra').textContent!).Cru).toBe(3);
  });
});

describe('CHOOSE_TIMEOUT', () => {
  beforeEach(() => localStorage.clear());

  function TimeoutHarness() {
    const { state, dispatch } = useGame();
    return (
      <>
        <button onClick={() => dispatch({ type: 'CHOOSE_TIMEOUT', option: { text: 'x', impact: 2, philosophy: 'utilitarismo', effects: { pans: { Fel: 2, Jus: -1 }, vices: { Cru: 1, Ind: 1 } } } })}>timeout</button>
        <div data-testid="sombra">{JSON.stringify(state.tribunal.vices)}</div>
        <div data-testid="pans">{JSON.stringify(state.tribunal.pans)}</div>
      </>
    );
  }

  it('suma los efectos de la opcion y un punto de Indiferencia por dejar correr el reloj', () => {
    render(<GameProvider><TimeoutHarness /></GameProvider>);
    fireEvent.click(screen.getByText('timeout'));
    expect(JSON.parse(screen.getByTestId('pans').textContent!).Fel).toBe(2);
    expect(JSON.parse(screen.getByTestId('sombra').textContent!)).toEqual({ Sob: 0, Corr: 0, Cru: 1, Ind: 2 });
  });
});

describe('storage-unavailable warning', () => {
  beforeEach(() => localStorage.clear());

  it('shows a toast once on mount when localStorage is unavailable', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });

    function ToastReader() {
      const { toast } = useGame();
      return <div data-testid="toast">{toast.visible ? toast.text : ''}</div>;
    }
    render(<GameProvider><ToastReader /></GameProvider>);

    expect(screen.getByTestId('toast').textContent).toBe('No se podrá guardar tu progreso en este navegador.');
    spy.mockRestore();
  });

  it('does not show the warning when localStorage works normally', () => {
    function ToastReader() {
      const { toast } = useGame();
      return <div data-testid="toast">{toast.visible ? toast.text : ''}</div>;
    }
    render(<GameProvider><ToastReader /></GameProvider>);
    expect(screen.getByTestId('toast').textContent).toBe('');
  });
});

describe('SET_ATENEO_SELECTION', () => {
  function AteneoHarness() {
    const { state, dispatch } = useGame();
    return (
      <>
        <button onClick={() => dispatch({ type: 'GO_TO_INTRO', length: 40 })}>go-intro</button>
        <button onClick={() => dispatch({ type: 'SET_ATENEO_SELECTION', ids: ['kant', 'mill'] })}>select-two</button>
        <button onClick={() => dispatch({ type: 'SET_ATENEO_SELECTION', ids: ['kant', 'mill', 'nietzsche', 'seneca', 'buda', 'aristoteles', 'locke'] })}>select-seven</button>
        <button onClick={() => dispatch({ type: 'BEGIN_GAME' })}>begin</button>
        <div data-testid="selection">{state.ateneoSelection.join(',')}</div>
      </>
    );
  }

  function renderAteneoHarness() {
    render(
      <GameProvider>
        <AteneoHarness />
      </GameProvider>,
    );
  }

  it('starts empty', () => {
    renderAteneoHarness();
    expect(screen.getByTestId('selection').textContent).toBe('');
  });

  it('stores selected ids', () => {
    renderAteneoHarness();
    fireEvent.click(screen.getByText('select-two'));
    expect(screen.getByTestId('selection').textContent).toBe('kant,mill');
  });

  it('caps at 6 even if more ids are dispatched', () => {
    renderAteneoHarness();
    fireEvent.click(screen.getByText('select-seven'));
    expect(screen.getByTestId('selection').textContent).toBe('kant,mill,nietzsche,seneca,buda,aristoteles');
  });

  it('resets to empty on GO_TO_INTRO', () => {
    renderAteneoHarness();
    fireEvent.click(screen.getByText('select-two'));
    fireEvent.click(screen.getByText('go-intro'));
    expect(screen.getByTestId('selection').textContent).toBe('');
  });

  it('is preserved through BEGIN_GAME', () => {
    renderAteneoHarness();
    fireEvent.click(screen.getByText('select-two'));
    fireEvent.click(screen.getByText('begin'));
    expect(screen.getByTestId('selection').textContent).toBe('kant,mill');
  });
});

describe('tiempo de reflexion: solo cuenta con la pestaña visible', () => {
  function Juego() {
    const { state, dispatch } = useGame();
    return (
      <>
        <button onClick={() => dispatch({ type: 'GO_TO_INTRO', length: 15 })}>intro</button>
        <button onClick={() => dispatch({ type: 'BEGIN_GAME' })}>begin</button>
        <button onClick={() => dispatch({ type: 'CHOOSE', option: state.sessionEvents[0].options[0] })}>choose</button>
        <div data-testid="tiempos">{state.decisionTimes.join(',')}</div>
      </>
    );
  }

  function ocultar(oculta: boolean) {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (oculta ? 'hidden' : 'visible') });
    document.dispatchEvent(new Event('visibilitychange'));
  }

  beforeEach(() => { localStorage.clear(); vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-01-01T10:00:00Z')); });
  afterEach(() => { ocultar(false); vi.useRealTimers(); });

  it('los minutos con la pestaña oculta no suman al tiempo de la decision', () => {
    render(<GameProvider><Juego /></GameProvider>);
    fireEvent.click(screen.getByText('intro'));
    fireEvent.click(screen.getByText('begin'));

    vi.setSystemTime(Date.now() + 10_000); // 10 s mirando el dilema
    ocultar(true);
    vi.setSystemTime(Date.now() + 600_000); // 10 min en otra pestaña
    ocultar(false);
    vi.setSystemTime(Date.now() + 5_000); // 5 s mas
    fireEvent.click(screen.getByText('choose'));

    expect(screen.getByTestId('tiempos').textContent).toBe('15000');
  });
});

describe('Ateneo: invitados cuando el alumno repite siempre la misma corriente', () => {
  function Partida() {
    const { state, dispatch } = useGame();
    const igual = { text: 'x', impact: 0, philosophy: 'utilitarismo' as const };
    return (
      <>
        <button onClick={() => {
          dispatch({ type: 'GO_TO_INTRO', length: 15 });
          dispatch({ type: 'SET_ATENEO_SELECTION', ids: ['mill', 'kant', 'buda'] });
          dispatch({ type: 'BEGIN_GAME' });
        }}>empezar</button>
        <button onClick={() => { dispatch({ type: 'CHOOSE', option: igual }); dispatch({ type: 'ADVANCE_FROM_FEEDBACK' }); }}>repetir</button>
        <button onClick={() => dispatch({ type: 'CONTINUE_GAME' })}>retomar</button>
        <div data-testid="seleccion">{state.ateneoSelection.join(',')}</div>
        <div data-testid="invitados">{state.ateneoInvitados.map(i => `${i.id}@${i.en}`).join(',')}</div>
      </>
    );
  }

  beforeEach(() => localStorage.clear());

  it('a la cuarta decision igual suma un invitado de otra corriente', () => {
    render(<GameProvider><Partida /></GameProvider>);
    fireEvent.click(screen.getByText('empezar'));
    for (let i = 0; i < 3; i++) fireEvent.click(screen.getByText('repetir'));
    expect(screen.getByTestId('invitados').textContent).toBe('');
    fireEvent.click(screen.getByText('repetir'));
    const inv = screen.getByTestId('invitados').textContent!;
    expect(inv).toMatch(/@4$/);
    const id = inv.split('@')[0];
    expect(['mill', 'kant', 'buda']).not.toContain(id);
    expect(screen.getByTestId('seleccion').textContent!.split(',')).toContain(id);
  });

  it('los invitados sobreviven a guardar y retomar', () => {
    render(<GameProvider><Partida /></GameProvider>);
    fireEvent.click(screen.getByText('empezar'));
    for (let i = 0; i < 5; i++) fireEvent.click(screen.getByText('repetir'));
    const antes = screen.getByTestId('invitados').textContent;
    expect(antes).not.toBe('');
    fireEvent.click(screen.getByText('retomar'));
    expect(screen.getByTestId('invitados').textContent).toBe(antes);
  });
});

describe('Ateneo: que pensadores leyo el alumno en cada dilema', () => {
  function Partida() {
    const { state, dispatch } = useGame();
    const o = { text: 'x', impact: 0, philosophy: 'utilitarismo' as const };
    return (
      <>
        <button onClick={() => { dispatch({ type: 'GO_TO_INTRO', length: 15 }); dispatch({ type: 'SET_ATENEO_SELECTION', ids: ['mill', 'kant', 'buda'] }); dispatch({ type: 'BEGIN_GAME' }); }}>empezar</button>
        <button onClick={() => dispatch({ type: 'ATENEO_VIEWED', leidos: ['kant'] })}>leer kant</button>
        <button onClick={() => dispatch({ type: 'ATENEO_VIEWED', leidos: ['kant', 'buda'] })}>leer kant y buda</button>
        <button onClick={() => { dispatch({ type: 'CHOOSE', option: o }); dispatch({ type: 'ADVANCE_FROM_FEEDBACK' }); }}>elegir</button>
        <button onClick={() => dispatch({ type: 'CONTINUE_GAME' })}>retomar</button>
        <div data-testid="leidos">{state.ateneoLeidos.map(l => l.join('+') || '-').join('|')}</div>
      </>
    );
  }
  beforeEach(() => localStorage.clear());

  it('guarda por dilema los pensadores leidos, sin repetir, y vuelve a vacio en el siguiente', () => {
    render(<GameProvider><Partida /></GameProvider>);
    fireEvent.click(screen.getByText('empezar'));
    fireEvent.click(screen.getByText('leer kant'));
    fireEvent.click(screen.getByText('leer kant y buda'));
    fireEvent.click(screen.getByText('elegir'));
    fireEvent.click(screen.getByText('elegir'));
    expect(screen.getByTestId('leidos').textContent).toBe('kant+buda|-');
  });

  it('sobrevive a guardar y retomar', () => {
    render(<GameProvider><Partida /></GameProvider>);
    fireEvent.click(screen.getByText('empezar'));
    fireEvent.click(screen.getByText('leer kant'));
    fireEvent.click(screen.getByText('elegir'));
    fireEvent.click(screen.getByText('elegir'));
    fireEvent.click(screen.getByText('retomar'));
    expect(screen.getByTestId('leidos').textContent).toBe('kant|-');
  });
});

describe('aviso «Partida guardada»', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  function Jugar() {
    const { state, dispatch, toast } = useGame();
    return (
      <>
        <button onClick={() => dispatch({ type: 'BEGIN_GAME' })}>begin</button>
        <button onClick={() => { dispatch({ type: 'CHOOSE', option: state.sessionEvents[0].options[0] }); dispatch({ type: 'ADVANCE_FROM_FEEDBACK' }); }}>elegir</button>
        <div data-testid="toast">{toast.visible ? toast.text : ''}</div>
      </>
    );
  }
  function jugarUnaDecision() {
    render(<GameProvider><Jugar /></GameProvider>);
    fireEvent.click(screen.getByText('begin'));
    fireEvent.click(screen.getByText('elegir'));
  }

  it('avisa que se guardo cuando el guardado quedo escrito', () => {
    jugarUnaDecision();
    expect(screen.getByTestId('toast').textContent).toBe('Partida guardada');
    expect(hasSavedGame()).toBe(true);
  });

  it('no avisa que se guardo si el almacenamiento rechaza la escritura (modo privado o lleno)', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
    jugarUnaDecision();
    expect(screen.getByTestId('toast').textContent).not.toBe('Partida guardada');
  });
});

describe('doble toque', () => {
  beforeEach(() => localStorage.clear());

  it('un segundo toque no suma otra decision ni saltea un dilema', () => {
    function Doble() {
      const { state, dispatch } = useGame();
      const option = state.sessionEvents[0]?.options[0];
      return (
        <>
          <button onClick={() => dispatch({ type: 'BEGIN_GAME' })}>empezar</button>
          <button onClick={() => option && dispatch({ type: 'CHOOSE', option })}>elegir</button>
          <button onClick={() => dispatch({ type: 'ADVANCE_FROM_FEEDBACK' })}>seguir</button>
          <div data-testid="estado">{state.decisions.length}/{state.current}</div>
        </>
      );
    }
    render(<GameProvider><Doble /></GameProvider>);
    fireEvent.click(screen.getByText('empezar'));
    fireEvent.click(screen.getByText('elegir'));
    fireEvent.click(screen.getByText('elegir'));
    expect(screen.getByTestId('estado').textContent).toBe('1/0');
    fireEvent.click(screen.getByText('seguir'));
    fireEvent.click(screen.getByText('seguir'));
    expect(screen.getByTestId('estado').textContent).toBe('1/1');
  });
});
