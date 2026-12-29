import { useEffect, useRef, useState } from 'react';
import { useGame } from '../state/useGame';
import { SalidaDialog } from './modals/SalidaDialog';

const MARCA = 'jdd-partida';

// El boton «Atras» del celular (o del navegador) en medio de una partida abre un cartel en vez de sacar al alumno del juego.
// Mientras hay un dilema en pantalla se deja UNA entrada extra en el historial: al tocar Atras se consume esa entrada,
// el cartel se abre y la entrada se vuelve a poner, asi el siguiente Atras (con el cartel abierto) lo cierra.
export function BackGuard() {
  const { state, dispatch } = useGame();
  const enPartida = state.screen === 'event';
  const abierto = state.salidaPendiente;
  const [avisoFinal, setAvisoFinal] = useState(false);
  const ref = useRef({ enPartida, abierto });
  ref.current = { enPartida, abierto };
  // Un history.back()/go() que lanzamos nosotros no debe abrir el cartel.
  const ignorar = useRef(0);

  const armar = () => { if (history.state?.[MARCA] !== true) history.pushState({ [MARCA]: true }, ''); };

  const veniaJugando = useRef(false);
  useEffect(() => {
    const marcada = history.state?.[MARCA] === true;
    if (enPartida) {
      armar();
    } else if (marcada && veniaJugando.current) {
      // salio de la partida por los botones del juego: la entrada extra se retira para que Atras no quede «muerto»
      ignorar.current++;
      history.back();
    } else if (marcada) {
      // Sobro de antes de recargar la pagina. Volver atras desde aca es cargar OTRA vez la pagina,
      // asi que solo se le quita la marca.
      history.replaceState(null, '');
    }
    veniaJugando.current = enPartida;
  }, [enPartida]);

  useEffect(() => {
    const alVolver = () => {
      if (ignorar.current > 0) { ignorar.current--; return; }
      const { enPartida: jugando, abierto: cartel } = ref.current;
      if (!jugando) return;
      armar();
      dispatch({ type: cartel ? 'CERRAR_SALIDA' : 'ABRIR_SALIDA' });
      setAvisoFinal(false);
    };
    window.addEventListener('popstate', alVolver);
    return () => window.removeEventListener('popstate', alVolver);
  }, [dispatch]);

  if (!abierto) return null;

  const salirDelJuego = () => {
    // Con una pagina anterior en el historial se vuelve a ella (saltando la entrada extra); en una app instalada se cierra.
    // Si no hay a donde volver, se retira la entrada extra y el siguiente «Atras» del sistema ya sale solo.
    if (history.length > 2) { ignorar.current += 1; history.go(-2); return; }
    if (window.matchMedia('(display-mode: standalone)').matches) window.close();
    ignorar.current++;
    history.back();
    setAvisoFinal(true);
  };

  return (
    <SalidaDialog
      avisoFinal={avisoFinal}
      hayGuardado={state.current > 0 && state.decisions.length > 0}
      onSalirPartida={() => dispatch({ type: 'EXIT_TO_MENU' })}
      onSalirJuego={salirDelJuego}
      onSeguir={() => { setAvisoFinal(false); dispatch({ type: 'CERRAR_SALIDA' }); }}
    />
  );
}
