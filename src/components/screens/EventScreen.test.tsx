import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { GameProvider } from '../../state/GameContext';
import { useGame } from '../../state/useGame';
import { EventScreen } from './EventScreen';
import { philosophers } from '../../data/philosophers';

function Harness() {
  const { state, dispatch } = useGame();
  if (state.screen !== 'event') {
    return <button onClick={() => dispatch({ type: 'BEGIN_GAME' })}>start</button>;
  }
  return <EventScreen />;
}

function renderHarness() {
  render(
    <GameProvider>
      <Harness />
    </GameProvider>,
  );
  fireEvent.click(screen.getByText('start'));
}

function ModesHarness({ hiddenPhilosophy = false, strictJudge = false }: { hiddenPhilosophy?: boolean; strictJudge?: boolean }) {
  const { state, dispatch } = useGame();
  if (state.screen !== 'event') {
    return (
      <>
        <button onClick={() => dispatch({ type: 'GO_TO_INTRO', length: 40, hiddenPhilosophy, strictJudge })}>go</button>
        <button onClick={() => dispatch({ type: 'BEGIN_GAME' })}>start</button>
      </>
    );
  }
  return <EventScreen />;
}

function renderModesHarness(modes: { hiddenPhilosophy?: boolean; strictJudge?: boolean }) {
  render(
    <GameProvider>
      <ModesHarness {...modes} />
    </GameProvider>,
  );
  fireEvent.click(screen.getByText('go'));
  fireEvent.click(screen.getByText('start'));
}

describe('EventScreen', () => {
  beforeEach(() => localStorage.clear());

  it('renders the first dilemma with an options grid and no feedback panel', () => {
    renderHarness();
    expect(document.getElementById('ev-title')?.textContent).toBeTruthy();
    expect(document.getElementById('opts')).toBeInTheDocument();
    expect(document.getElementById('feedback-panel')).not.toBeInTheDocument();
  });

  it('keeps showing the answered dilemma under the feedback panel until "Continuar" is clicked (regression: title used to jump to the next dilemma immediately)', () => {
    renderHarness();
    const titleBefore = document.getElementById('ev-title')?.textContent;

    const options = document.querySelectorAll('.option-card');
    expect(options.length).toBeGreaterThan(0);
    fireEvent.click(options[0]);

    // Feedback panel appears, but the title underneath must NOT have changed yet.
    expect(document.getElementById('feedback-panel')).toBeInTheDocument();
    expect(document.getElementById('ev-title')?.textContent).toBe(titleBefore);
    expect(document.getElementById('opts')).not.toBeInTheDocument();

    const continueBtn = document.querySelector('.fb-continue') as HTMLButtonElement;
    expect(continueBtn).toBeTruthy();
    fireEvent.click(continueBtn);

    // Only now should the view advance to the next dilemma and the panel disappear.
    expect(document.getElementById('feedback-panel')).not.toBeInTheDocument();
    expect(document.getElementById('opts')).toBeInTheDocument();
  });

  it('shows "Ver el Veredicto Final" as the continue label on the last dilemma', () => {
    renderHarness();
    // Walk through all 40 dilemmas, always picking the first option.
    for (let i = 0; i < 40; i++) {
      fireEvent.click(document.querySelectorAll('.option-card')[0]);
      const continueBtn = document.querySelector('.fb-continue') as HTMLButtonElement;
      if (i === 39) {
        expect(continueBtn.textContent).toContain('Ver el Veredicto Final');
      } else {
        expect(continueBtn.textContent).toContain('Continuar');
      }
      fireEvent.click(continueBtn);
    }
  });

  it('shows the philosophy chip on option cards by default', () => {
    renderHarness();
    expect(document.querySelector('.option-tag')).toBeInTheDocument();
  });
});

describe('EventScreen hiddenPhilosophy mode', () => {
  beforeEach(() => localStorage.clear());

  it('hides the philosophy chip on option cards before choosing', () => {
    renderModesHarness({ hiddenPhilosophy: true });
    expect(document.querySelector('.option-tag')).not.toBeInTheDocument();
  });

  it('still reveals the philosophy in the feedback panel after choosing', () => {
    renderModesHarness({ hiddenPhilosophy: true });
    fireEvent.click(document.querySelectorAll('.option-card')[0]);
    expect(document.getElementById('feedback-panel')).toBeInTheDocument();
    expect(document.querySelector('.fb-header .chip')).toBeInTheDocument();
  });
});

describe('EventScreen strictJudge mode', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows a countdown timer', () => {
    renderModesHarness({ strictJudge: true });
    expect(document.querySelector('.strict-timer')).toBeInTheDocument();
  });

  it('auto-picks an option and shows feedback once the countdown reaches zero', () => {
    renderModesHarness({ strictJudge: true });
    act(() => { vi.advanceTimersByTime(21000); });
    expect(document.getElementById('feedback-panel')).toBeInTheDocument();
  });

  it('el reloj se detiene mientras el Ateneo esta abierto: leerlo no puede costar el dilema', () => {
    function Juego() {
      const { state, dispatch } = useGame();
      if (state.screen !== 'event') {
        return (
          <button onClick={() => {
            dispatch({ type: 'GO_TO_INTRO', length: 15, strictJudge: true });
            dispatch({ type: 'SET_ATENEO_SELECTION', ids: ['kant', 'mill', 'buda'] });
            dispatch({ type: 'BEGIN_GAME' });
          }}
          >go</button>
        );
      }
      return <EventScreen />;
    }
    render(<GameProvider><Juego /></GameProvider>);
    fireEvent.click(screen.getByText('go'));
    fireEvent.click(document.querySelector('.ateneo-open-btn') as HTMLElement);
    act(() => { vi.advanceTimersByTime(40000); }); // el doble del limite
    expect(document.getElementById('feedback-panel')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('Cerrar'));
    act(() => { vi.advanceTimersByTime(21000); });
    expect(document.getElementById('feedback-panel')).toBeInTheDocument();
  });

  it('con la app en segundo plano el reloj no corre: al volver, el alumno conserva su tiempo', () => {
    renderModesHarness({ strictJudge: true });
    const visibilidad = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    try {
      act(() => { vi.advanceTimersByTime(60000); }); // un minuto fuera: el triple del limite
      expect(document.getElementById('feedback-panel')).not.toBeInTheDocument();
      expect(document.querySelector('.strict-timer')?.textContent).toContain('20s');
      visibilidad.mockReturnValue('visible');
      act(() => { vi.advanceTimersByTime(5000); });
      expect(document.querySelector('.strict-timer')?.textContent).toContain('15s');
      act(() => { vi.advanceTimersByTime(16000); });
      expect(document.getElementById('feedback-panel')).toBeInTheDocument();
    } finally {
      visibilidad.mockRestore();
    }
  });

  it('con el cartel de «Atras» abierto el reloj espera', () => {
    function ConCartel() {
      const { state, dispatch } = useGame();
      if (state.screen !== 'event') {
        return (
          <>
            <button onClick={() => dispatch({ type: 'GO_TO_INTRO', length: 40, strictJudge: true })}>go</button>
            <button onClick={() => dispatch({ type: 'BEGIN_GAME' })}>start</button>
          </>
        );
      }
      return (
        <>
          <button onClick={() => dispatch({ type: 'ABRIR_SALIDA' })}>abrir</button>
          <button onClick={() => dispatch({ type: 'CERRAR_SALIDA' })}>cerrar</button>
          <EventScreen />
        </>
      );
    }
    render(<GameProvider><ConCartel /></GameProvider>);
    fireEvent.click(screen.getByText('go'));
    fireEvent.click(screen.getByText('start'));
    fireEvent.click(screen.getByText('abrir'));
    act(() => { vi.advanceTimersByTime(60000); });
    expect(document.getElementById('feedback-panel')).not.toBeInTheDocument();
    expect(document.querySelector('.strict-timer')?.textContent).toContain('20s');
    fireEvent.click(screen.getByText('cerrar'));
    act(() => { vi.advanceTimersByTime(5000); });
    expect(document.querySelector('.strict-timer')?.textContent).toContain('15s');
  });

  it('does not show a countdown timer when strictJudge is off', () => {
    renderModesHarness({ strictJudge: false });
    expect(document.querySelector('.strict-timer')).not.toBeInTheDocument();
  });
});

// Every dilemma in the pool (ids 1-85) now has Ateneo content.
const ATENEO_COVERED_IDS = new Set(Array.from({ length: 85 }, (_, i) => i + 1));

describe('EventScreen Ateneo button', () => {
  function AteneoHarness({ selection }: { selection: string[] }) {
    const { state, dispatch } = useGame();
    if (state.screen !== 'event') {
      return (
        <>
          <button onClick={() => {
            dispatch({ type: 'GO_TO_INTRO', length: 39 });
            dispatch({ type: 'SET_ATENEO_SELECTION', ids: selection });
            dispatch({ type: 'BEGIN_GAME' });
          }}
          >
            go
          </button>
        </>
      );
    }
    return (
      <>
        <div data-testid="current-id">{state.sessionEvents[state.current]?.id}</div>
        <div data-testid="vistas">{state.ateneoViewsCurrent}</div>
        <EventScreen />
      </>
    );
  }

  function renderAteneoHarness(selection: string[]) {
    render(
      <GameProvider>
        <AteneoHarness selection={selection} />
      </GameProvider>,
    );
    fireEvent.click(screen.getByText('go'));
  }

  // Advances through dilemmas (always picking the first option) until
  // landing on one covered by Ateneo content — trivially the first one,
  // since the whole pool is covered, but kept generic in case future
  // dilemmas are added to the pool without content yet.
  function advanceToCoveredDilemma() {
    for (let i = 0; i < 39; i++) {
      const currentId = Number(screen.getByTestId('current-id').textContent);
      if (ATENEO_COVERED_IDS.has(currentId)) return;
      fireEvent.click(document.querySelectorAll('.option-card')[0]);
      fireEvent.click(document.querySelector('.fb-continue') as HTMLButtonElement);
    }
    throw new Error('No covered dilemma found in this session');
  }

  it('shows the Ateneo button on a covered dilemma when a philosopher is selected', () => {
    renderAteneoHarness(['kant']);
    advanceToCoveredDilemma();
    expect(document.querySelector('.ateneo-open-btn')).toBeInTheDocument();
  });

  it('hides the Ateneo button when no philosopher is selected', () => {
    renderAteneoHarness([]);
    advanceToCoveredDilemma();
    expect(document.querySelector('.ateneo-open-btn')).not.toBeInTheDocument();
  });

  it('avisa en cada dilema que un pensador tiene un comentario, con su nombre', () => {
    renderAteneoHarness(['kant']);
    advanceToCoveredDilemma();
    const aviso = document.querySelector('.ateneo-open-btn') as HTMLElement;
    expect(aviso.textContent).toContain('Kant tiene un comentario');
  });

  it('el aviso cambia a «ya leído» despues de leer, y sigue pudiendo reabrirse', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      renderAteneoHarness(['kant']);
      advanceToCoveredDilemma();
      fireEvent.click(document.querySelector('.ateneo-open-btn') as HTMLElement);
      vi.setSystemTime(Date.now() + 6000);
      fireEvent.click(screen.getByText('Cerrar'));
      const aviso = document.querySelector('.ateneo-open-btn') as HTMLElement;
      expect(aviso.textContent).not.toContain('tiene un comentario');
      expect(aviso.textContent).toContain('leíste');
    } finally {
      vi.useRealTimers();
    }
  });

  it('opens the modal with the selected philosopher\'s comment on click', () => {
    renderAteneoHarness(['kant']);
    advanceToCoveredDilemma();
    fireEvent.click(document.querySelector('.ateneo-open-btn') as HTMLElement);
    expect(document.getElementById('ateneo-modal')).toBeInTheDocument();
    expect(screen.getByText('Immanuel Kant')).toBeInTheDocument();
  });

  it('abrir y cerrar el Ateneo enseguida no cuenta como consulta; leerlo 5 s o mas, si', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      renderAteneoHarness(['kant']);
      advanceToCoveredDilemma();

      fireEvent.click(document.querySelector('.ateneo-open-btn') as HTMLElement);
      fireEvent.click(screen.getByText('Cerrar'));
      expect(screen.getByTestId('vistas').textContent).toBe('0');

      fireEvent.click(document.querySelector('.ateneo-open-btn') as HTMLElement);
      vi.setSystemTime(Date.now() + 6000);
      fireEvent.click(screen.getByText('Cerrar'));
      expect(screen.getByTestId('vistas').textContent).toBe('1');
    } finally {
      vi.useRealTimers();
    }
  });

  it('se juega solo con teclado: las opciones se enfocan, Enter elige y el foco pasa a «Continuar»', () => {
    renderHarness();
    const tarjetas = document.querySelectorAll<HTMLElement>('.option-card');
    expect(tarjetas.length).toBeGreaterThanOrEqual(4);
    tarjetas.forEach(t => { expect(t.tabIndex).toBe(0); expect(t.getAttribute('role')).toBe('button'); });

    fireEvent.keyDown(tarjetas[0], { key: 'Enter' });
    expect(document.querySelector('.feedback-panel')).not.toBeNull();
    expect(document.activeElement).toBe(document.querySelector('.fb-continue'));
  });

  it('la barra espaciadora tambien elige', () => {
    renderHarness();
    fireEvent.keyDown(document.querySelectorAll<HTMLElement>('.option-card')[1], { key: ' ' });
    expect(document.querySelector('.feedback-panel')).not.toBeNull();
  });
});

describe('EventScreen: el Ateneo despues de elegir', () => {
  function Juego({ seleccion }: { seleccion: string[] }) {
    const { state, dispatch } = useGame();
    if (state.screen !== 'event') {
      return (
        <button onClick={() => {
          dispatch({ type: 'GO_TO_INTRO', length: 15 });
          dispatch({ type: 'SET_ATENEO_SELECTION', ids: seleccion });
          dispatch({ type: 'BEGIN_GAME' });
        }}>go</button>
      );
    }
    return (
      <>
        <button onClick={() => { dispatch({ type: 'CHOOSE', option: { text: 'x', impact: 0, philosophy: 'utilitarismo' } }); dispatch({ type: 'ADVANCE_FROM_FEEDBACK' }); }}>repetir</button>
        <EventScreen />
      </>
    );
  }
  beforeEach(() => localStorage.clear());

  it('el panel de feedback dice quien piensa como la opcion elegida y quien mira distinto', () => {
    const seleccion = ['kant', 'mill', 'buda'];
    render(<GameProvider><Juego seleccion={seleccion} /></GameProvider>);
    fireEvent.click(screen.getByText('go'));
    const carta = document.querySelector('.option-card') as HTMLElement;
    const corriente = carta.getAttribute('data-p');
    fireEvent.click(carta);

    const panel = document.querySelector('.fb-ateneo') as HTMLElement;
    expect(panel).not.toBeNull();
    const coinciden = philosophers.filter(p => seleccion.includes(p.id) && p.philosophy === corriente);
    const difieren = philosophers.filter(p => seleccion.includes(p.id) && p.philosophy !== corriente);
    for (const p of coinciden) expect(panel.querySelector('.fb-ateneo-coinciden')?.textContent).toContain(p.name.split(' (')[0].split(' ').pop()!);
    for (const p of difieren) expect(panel.querySelector('.fb-ateneo-difieren')?.textContent).toContain(p.name.split(' (')[0].split(' ').pop()!);
  });

  it('sin Ateneo elegido no se muestra el bloque', () => {
    render(<GameProvider><Juego seleccion={[]} /></GameProvider>);
    fireEvent.click(screen.getByText('go'));
    fireEvent.click(document.querySelector('.option-card') as HTMLElement);
    expect(document.querySelector('.fb-ateneo')).toBeNull();
  });

  it('cuando el Ateneo suma a un invitado, el dilema lo anuncia y el aviso es suyo', () => {
    render(<GameProvider><Juego seleccion={['mill', 'kant', 'buda']} /></GameProvider>);
    fireEvent.click(screen.getByText('go'));
    expect(document.querySelector('.ateneo-invitado')).toBeNull();
    for (let i = 0; i < 4; i++) fireEvent.click(screen.getByText('repetir'));
    const cartel = document.querySelector('.ateneo-invitado') as HTMLElement;
    expect(cartel).not.toBeNull();
    expect(cartel.textContent).toContain('se suma al Ateneo');
    const aviso = document.querySelector('.ateneo-open-btn') as HTMLElement;
    const nombreInvitado = cartel.querySelector('b')!.textContent!;
    expect(aviso.textContent).toContain(nombreInvitado);
  });
});

describe('tarjeta elegida', () => {
  beforeEach(() => {
    localStorage.clear();
    // con View Transitions hay animacion: la tarjeta se destaca antes de irse
    Object.assign(document, { startViewTransition: (cb: () => void) => { cb(); return { ready: Promise.resolve() }; } });
    vi.useFakeTimers();
  });
  afterEach(() => {
    delete (document as { startViewTransition?: unknown }).startViewTransition;
    vi.useRealTimers();
  });

  it('se destaca, apaga las otras y recien despues abre la respuesta; un segundo toque no cambia la eleccion', () => {
    renderHarness();
    const [primera, segunda] = document.querySelectorAll('.option-card');
    fireEvent.click(primera);
    fireEvent.click(segunda);

    expect(primera).toHaveClass('chosen');
    expect(segunda).toHaveClass('dimmed');
    expect(document.getElementById('feedback-panel')).not.toBeInTheDocument();

    act(() => { vi.advanceTimersByTime(600); });
    expect(document.getElementById('feedback-panel')).toBeInTheDocument();
    expect(document.querySelector('.fb-chosen-text')?.textContent).toBe(primera.querySelector('.option-text')?.textContent);
  });
});
