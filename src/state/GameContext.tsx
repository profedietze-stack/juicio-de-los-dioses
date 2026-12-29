import { useCallback, useEffect, useReducer, useRef, useState, type ReactNode } from 'react';
import type { GameState, Dilemma, DilemmaOption } from '../types';
import { eventPool } from '../data/dilemmas';
import { buildNewSession, recordSeenDilemas, sortearOpciones, FULL_SESSION_LENGTH } from '../engine/poolBuilder';
import { autosave, clearSavedGame, loadSavedGame, saveHistory, saveSnapshot, saveUnlockedAchievements, isStorageAvailable } from '../engine/persistence';
import { checkAchievements } from '../engine/achievements';
import { startMusic } from '../engine/music';
import { computeResults } from '../engine/results';
import { tribunalVacio, aplicarEfectos } from '../engine/tribunal';
import { computeEngagement } from '../engine/engagement';
import { proximoInvitado } from '../engine/ateneo';
import { PHILO_DATA } from '../data/philosophies';
import { GameContext } from './useGame';
import { transicion } from '../engine/transicion';

export type Action =
  | { type: 'GO_TO_SCREEN'; screen: GameState['screen'] }
  | { type: 'GO_TO_INTRO'; length: number; hiddenPhilosophy?: boolean; strictJudge?: boolean }
  | { type: 'SET_GAME_MODE'; hiddenPhilosophy?: boolean; strictJudge?: boolean }
  | { type: 'SET_ATENEO_SELECTION'; ids: string[] }
  | { type: 'BEGIN_GAME' }
  | { type: 'CONTINUE_GAME' }
  | { type: 'CHOOSE'; option: DilemmaOption }
  | { type: 'CHOOSE_TIMEOUT'; option: DilemmaOption }
  | { type: 'ATENEO_VIEWED'; leidos: string[] }
  | { type: 'PAUSE_DILEMMA'; at: number }
  | { type: 'RESUME_DILEMMA'; at: number }
  | { type: 'ADVANCE_FROM_FEEDBACK' }
  | { type: 'TICK_TIMER' }
  | { type: 'EXIT_TO_MENU' }
  | { type: 'ABRIR_SALIDA' }
  | { type: 'CERRAR_SALIDA' }
  | { type: 'SET_UNLOCKED'; unlocked: string[] };

// Las que cambian lo que se ve: se muestran con un fundido.
const CON_TRANSICION: ReadonlySet<Action['type']> = new Set([
  'GO_TO_SCREEN', 'GO_TO_INTRO', 'BEGIN_GAME', 'CONTINUE_GAME', 'CHOOSE', 'CHOOSE_TIMEOUT',
  'ADVANCE_FROM_FEEDBACK', 'EXIT_TO_MENU', 'ABRIR_SALIDA', 'CERRAR_SALIDA',
]);

// Dejar que se acabe el reloj es mirar para otro lado: alimenta la Indiferencia.
const CASTIGO_POR_TIEMPO = { pans: {}, vices: { Ind: 1 } };

const initialState: GameState = {
  screen: 'menu',
  sessionEvents: [],
  current: 0,
  tribunal: tribunalVacio(),
  decisions: [],
  startTime: null,
  timerSeconds: 0,
  unlocked: [],
  feedback: null,
  pendingLength: FULL_SESSION_LENGTH,
  hiddenPhilosophy: false,
  strictJudge: false,
  ateneoSelection: [],
  ateneoInvitados: [],
  dilemmaStartTime: null,
  dilemmaPausedAt: null,
  decisionTimes: [],
  ateneoViewsCurrent: 0,
  ateneoConsultCounts: [],
  ateneoLeidosCurrent: [],
  ateneoLeidos: [],
  salidaPendiente: false,
};

// Tiempo que el alumno tuvo el dilema delante: descuenta el que pasó con la pestaña
// oculta (si está oculta ahora, corta en el momento en que se ocultó).
function tiempoActivo(state: GameState): number {
  if (!state.dilemmaStartTime) return 0;
  return Math.max(0, (state.dilemmaPausedAt ?? Date.now()) - state.dilemmaStartTime);
}

function reducer(state: GameState, action: Action): GameState {
  switch (action.type) {
    case 'GO_TO_SCREEN':
      return { ...state, screen: action.screen };

    case 'GO_TO_INTRO':
      return {
        ...state,
        screen: 'intro',
        pendingLength: action.length,
        hiddenPhilosophy: action.hiddenPhilosophy ?? false,
        strictJudge: action.strictJudge ?? false,
        ateneoSelection: [],
      };

    case 'SET_GAME_MODE':
      return {
        ...state,
        hiddenPhilosophy: action.hiddenPhilosophy ?? state.hiddenPhilosophy,
        strictJudge: action.strictJudge ?? state.strictJudge,
      };

    case 'SET_ATENEO_SELECTION':
      return { ...state, ateneoSelection: action.ids.slice(0, 6) };

    case 'BEGIN_GAME': {
      // "Comenzar el Juicio" — always starts fresh (clearSavedGame happens as a side effect).
      const sessionEvents = buildNewSession(state.pendingLength);
      return {
        ...initialState,
        screen: 'event',
        sessionEvents,
        startTime: Date.now(),
        hiddenPhilosophy: state.hiddenPhilosophy,
        strictJudge: state.strictJudge,
        ateneoSelection: state.ateneoSelection,
        dilemmaStartTime: Date.now(),
      };
    }

    case 'CONTINUE_GAME': {
      const saved = loadSavedGame();
      if (!saved) return { ...state, screen: 'intro' };
      const idMap = new Map(eventPool.map(e => [e.id, e]));
      // El autosave guarda solo los ids, asi que al reconstruir salen las opciones en
      // el orden en que estan escritas — con el sesgo intacto para lo que queda de
      // partida. Se vuelven a sortear: los dilemas ya respondidos no se muestran de
      // nuevo, asi que el alumno solo ve el orden nuevo en los que le faltan.
      const sessionEvents = saved.eventIds
        .map(id => idMap.get(id))
        .filter((e): e is Dilemma => Boolean(e))
        .map(sortearOpciones);
      // If any saved dilema id no longer exists in the current pool (e.g. a
      // content update removed one), `current` and `decisions` were indexed
      // against a session shape that no longer matches — discard the whole
      // save rather than risk misaligning the two.
      const isConsistent = sessionEvents.length === saved.eventIds.length
        && saved.current >= 0 && saved.current < sessionEvents.length;
      if (!isConsistent) {
        clearSavedGame();
        return { ...state, screen: 'intro' };
      }
      return {
        ...initialState,
        screen: 'event',
        sessionEvents,
        current: saved.current,
        tribunal: saved.tribunal,
        hiddenPhilosophy: saved.hiddenPhilosophy,
        strictJudge: saved.strictJudge,
        ateneoSelection: saved.ateneoSelection,
        ateneoInvitados: saved.ateneoInvitados ?? [],
        decisions: saved.decisions,
        unlocked: saved.unlocked,
        startTime: Date.now() - saved.elapsed * 1000,
        // Deliberation time for decisions made before this save point isn't
        // recoverable; pad with 0s so `decisionTimes` stays aligned 1:1 with
        // `decisions` rather than shifting the engagement calc out of sync.
        decisionTimes: saved.decisionTimes ?? saved.decisions.map(() => 0),
        ateneoConsultCounts: saved.ateneoConsultCounts ?? saved.decisions.map(() => 0),
        ateneoLeidos: saved.ateneoLeidos ?? saved.decisions.map(() => []),
        dilemmaStartTime: Date.now(),
      };
    }

    case 'CHOOSE': {
      // Con el fundido el panel aparece un cuadro despues: un segundo toque no puede elegir dos veces.
      if (state.feedback) return state;
      // Note: `current` deliberately does NOT advance here. The original
      // keeps showing the just-answered dilemma underneath the feedback
      // panel and only calls loadEvent() again (which reads the advanced
      // index) once the player clicks "Continuar". Advancing `current`
      // immediately would make EventScreen re-render with the *next*
      // dilemma's title/quote/description while the feedback panel still
      // describes the previous choice.
      const tribunal = aplicarEfectos(state.tribunal, action.option.effects);
      const elapsed = tiempoActivo(state);
      return {
        ...state,
        tribunal,
        decisions: [...state.decisions, action.option],
        decisionTimes: [...state.decisionTimes, elapsed],
        ateneoConsultCounts: [...state.ateneoConsultCounts, state.ateneoViewsCurrent],
        ateneoLeidos: [...state.ateneoLeidos, state.ateneoLeidosCurrent],
        feedback: action.option,
      };
    }

    case 'CHOOSE_TIMEOUT': {
      if (state.feedback) return state;
      // Same as CHOOSE, plus a cost in Indiferencia for letting the clock run
      // out under Juez Estricto mode.
      const tribunal = aplicarEfectos(aplicarEfectos(state.tribunal, action.option.effects), CASTIGO_POR_TIEMPO);
      const elapsed = tiempoActivo(state);
      return {
        ...state,
        tribunal,
        decisions: [...state.decisions, action.option],
        decisionTimes: [...state.decisionTimes, elapsed],
        ateneoConsultCounts: [...state.ateneoConsultCounts, state.ateneoViewsCurrent],
        ateneoLeidos: [...state.ateneoLeidos, state.ateneoLeidosCurrent],
        feedback: action.option,
      };
    }

    case 'PAUSE_DILEMMA':
      return state.dilemmaPausedAt === null ? { ...state, dilemmaPausedAt: action.at } : state;

    case 'RESUME_DILEMMA': {
      if (state.dilemmaPausedAt === null) return state;
      const oculto = action.at - state.dilemmaPausedAt;
      return { ...state, dilemmaPausedAt: null, dilemmaStartTime: state.dilemmaStartTime ? state.dilemmaStartTime + oculto : null };
    }

    case 'ATENEO_VIEWED':
      return {
        ...state,
        ateneoViewsCurrent: state.ateneoViewsCurrent + 1,
        ateneoLeidosCurrent: [...new Set([...state.ateneoLeidosCurrent, ...action.leidos])],
      };

    case 'ADVANCE_FROM_FEEDBACK': {
      if (!state.feedback) return state;
      const nextCurrent = state.current + 1;
      if (nextCurrent >= state.sessionEvents.length) {
        return { ...state, current: nextCurrent, screen: 'result', feedback: null };
      }
      // Si viene repitiendo siempre la misma corriente, el Ateneo suma a alguien que piensa distinto.
      const invitado = proximoInvitado(state.ateneoSelection, state.decisions, state.ateneoInvitados);
      return {
        ...state,
        current: nextCurrent,
        feedback: null,
        dilemmaStartTime: Date.now(),
        dilemmaPausedAt: null,
        ateneoViewsCurrent: 0,
        ateneoLeidosCurrent: [],
        ateneoSelection: invitado ? [...state.ateneoSelection, invitado.id] : state.ateneoSelection,
        ateneoInvitados: invitado ? [...state.ateneoInvitados, { id: invitado.id, en: state.decisions.length }] : state.ateneoInvitados,
      };
    }

    case 'TICK_TIMER':
      return { ...state, timerSeconds: state.startTime ? Math.floor((Date.now() - state.startTime) / 1000) : 0 };

    case 'EXIT_TO_MENU':
      return { ...state, screen: 'menu', salidaPendiente: false };

    case 'ABRIR_SALIDA':
      return state.screen === 'event' ? { ...state, salidaPendiente: true } : state;

    case 'CERRAR_SALIDA':
      return { ...state, salidaPendiente: false };

    case 'SET_UNLOCKED':
      return { ...state, unlocked: action.unlocked };

    default:
      return state;
  }
}

export function GameProvider({ children }: { children: ReactNode }) {
  const [state, aplicar] = useReducer(reducer, initialState);
  const dispatch = useCallback((action: Action) => {
    if (CON_TRANSICION.has(action.type)) transicion(() => aplicar(action));
    else aplicar(action);
  }, []);
  const finishedRef = useRef(false);
  // Los efectos de abajo corren a proposito solo al cambiar de pantalla o de dilema; leen el
  // resto del estado de este ref para no volver a dispararse con cada cambio.
  const latest = useRef(state);
  latest.current = state;
  // (el lint confunde `state.current` con un ref: por eso estos dos nombres sueltos)
  const { screen, current: dilemaActual } = state;
  const [toast, setToast] = useState<{ visible: boolean; text: string }>({ visible: false, text: 'Partida guardada' });
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function showToast(text: string, duration: number) {
    setToast({ visible: true, text });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(t => ({ ...t, visible: false })), duration);
  }

  // One-time check: if localStorage can't actually be written to (private
  // browsing, full quota), tell the player their progress won't persist.
  useEffect(() => {
    if (!isStorageAvailable()) {
      showToast('No se podrá guardar tu progreso en este navegador.', 5000);
    }
  }, []);

  // Timer tick while an event is in progress.
  useEffect(() => {
    if (state.screen !== 'event') return;
    const id = setInterval(() => dispatch({ type: 'TICK_TIMER' }), 1000);
    return () => clearInterval(id);
  }, [state.screen, dispatch]);

  // Con la pestaña oculta el tiempo no cuenta como reflexión: dejar el juego abierto
  // y salir a hacer otra cosa no puede dar el puntaje de «se detuvo a pensar».
  useEffect(() => {
    if (state.screen !== 'event') return;
    const alCambiar = () => dispatch({ type: document.visibilityState === 'hidden' ? 'PAUSE_DILEMMA' : 'RESUME_DILEMMA', at: Date.now() });
    document.addEventListener('visibilitychange', alCambiar);
    return () => document.removeEventListener('visibilitychange', alCambiar);
  }, [state.screen, dispatch]);

  // One continuous session playlist, independent of which screen is showing
  // — starts once when GameProvider mounts (after the splash screen, see
  // App.tsx) and keeps playing through menu<->game navigation. The engine
  // is idempotent while already playing, so this is a single start, not a
  // per-screen restart.
  useEffect(() => {
    startMusic();
  }, []);

  // Autosave at the beginning of each dilema, skipping the very first
  // (nothing to resume yet) — matches the original's `if (S.current > 0)`.
  useEffect(() => {
    const st = latest.current;
    if (st.screen !== 'event' || st.current === 0 || !st.startTime) return;
    const guardado = autosave({
      current: st.current,
      tribunal: st.tribunal,
      hiddenPhilosophy: st.hiddenPhilosophy,
      strictJudge: st.strictJudge,
      ateneoSelection: st.ateneoSelection,
      ateneoInvitados: st.ateneoInvitados,
      startTime: st.startTime,
      elapsed: Math.floor((Date.now() - st.startTime) / 1000),
      decisions: st.decisions,
      unlocked: st.unlocked,
      eventIds: st.sessionEvents.map(e => e.id),
      decisionTimes: st.decisionTimes,
      ateneoConsultCounts: st.ateneoConsultCounts,
      ateneoLeidos: st.ateneoLeidos,
    });
    if (guardado) showToast('Partida guardada', 2400);
  }, [screen, dilemaActual]);

  // On reaching the result screen: compute the ending, persist history +
  // snapshot + achievements + seen-dilemma stamps, exactly once per game.
  useEffect(() => {
    const st = latest.current;
    if (st.screen !== 'result' || finishedRef.current) return;
    finishedRef.current = true;
    clearSavedGame();

    const totalTime = st.startTime ? Math.floor((Date.now() - st.startTime) / 1000) : 0;
    const r = computeResults(st.decisions, st.tribunal, totalTime);
    const unlocked = checkAchievements({
      score: r.score, endingKey: r.endingKey, time: totalTime, decisions: st.decisions,
      eventIds: st.sessionEvents.map(e => e.id),
    });
    dispatch({ type: 'SET_UNLOCKED', unlocked });
    saveUnlockedAchievements(unlocked);

    const engagement = computeEngagement(
      st.sessionEvents, st.decisions, st.decisionTimes,
      st.ateneoConsultCounts, st.ateneoLeidos,
    );

    const date = new Date().toLocaleDateString('es-AR', { day: '2-digit', month: 'short', year: 'numeric' });
    saveHistory({
      score: r.score, time: totalTime, ending: r.ending.title, endingKey: r.endingKey,
      dominant: r.dom, pcts: r.pcts, counts: r.counts, diversity: r.diversity,
      date, dateISO: new Date().toISOString(),
    });
    saveSnapshot({
      id: 'snap_' + Date.now(), date, score: r.score, time: totalTime,
      ending: r.ending.title, endingIcon: r.ending.icon,
      dominant: r.dom, domLabel: PHILO_DATA[r.dom]?.label || r.dom,
      sec: r.sec, secLabel: PHILO_DATA[r.sec]?.label || r.sec,
      thr: r.thr, thrLabel: PHILO_DATA[r.thr]?.label || r.thr,
      pcts: r.pcts, ranked: r.ranked, diversity: r.diversity,
      narrative: r.ending.narrative, decisions: st.decisions.length,
      engagementEvidence: [...engagement.dedicacion, ...engagement.exploracion],
      topDeliberated: engagement.topDeliberated,
    });
    recordSeenDilemas(st.sessionEvents);
  }, [state.screen, dispatch]);

  // Reset the "finished" guard whenever a new game starts.
  useEffect(() => {
    if (screen === 'event' && dilemaActual === 0) finishedRef.current = false;
  }, [screen, dilemaActual]);

  return <GameContext.Provider value={{ state, dispatch, toast }}>{children}</GameContext.Provider>;
}
