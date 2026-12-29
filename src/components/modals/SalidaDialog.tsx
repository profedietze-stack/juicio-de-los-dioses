import { createPortal } from 'react-dom';
import { snd } from '../../engine/audio';
import { useModal } from './useModal';

interface SalidaDialogProps {
  /** Se mostro «Salir del juego» pero esta pantalla no se puede cerrar desde la pagina: hay que tocar Atras una vez mas. */
  avisoFinal: boolean;
  /** Ya hay una partida guardada que se puede retomar (el autoguardado empieza en el 2.o dilema). */
  hayGuardado: boolean;
  onSalirPartida: () => void;
  onSalirJuego: () => void;
  onSeguir: () => void;
}

// Cartel del boton «Atras» del celular (y del navegador) durante una partida.
export function SalidaDialog({ avisoFinal, hayGuardado, onSalirPartida, onSalirJuego, onSeguir }: SalidaDialogProps) {
  const ref = useModal<HTMLDivElement>(onSeguir);
  return createPortal(
    <div
      id="salida-dialog"
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label="Salir"
      style={{ position: 'fixed', inset: 0, zIndex: 8100, background: 'rgba(0,0,0,.85)', backdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1.5rem' }}
      onClick={(e) => { if (e.target === e.currentTarget) onSeguir(); }}
    >
      <div
        className="fade-up"
        style={{ maxWidth: 420, width: '100%', background: 'rgba(10,10,24,.99)', border: '1px solid rgba(212,175,55,.4)', padding: '2rem 1.8rem 1.6rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}
      >
        <div style={{ fontFamily: "'Cinzel',serif", fontSize: '.98rem', color: 'var(--gold)', letterSpacing: 2, textAlign: 'center', lineHeight: 1.3 }}>
          {avisoFinal ? 'Un toque más' : '¿Querés salir?'}
        </div>
        <div style={{ fontSize: '.9rem', lineHeight: 1.7, color: 'var(--text)', textAlign: 'center' }}>
          {avisoFinal
            ? 'Tocá «Atrás» una vez más para salir del juego.'
            : hayGuardado
              ? 'Tu partida queda guardada en el último dilema que empezaste.'
              : 'Todavía no hay nada guardado: si salís ahora, empezás de nuevo.'}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '.6rem', marginTop: '.2rem' }}>
          {!avisoFinal && (
            <>
              <button className="btn" style={{ fontSize: '.8rem', padding: '.8rem 1.5rem' }} onClick={() => { snd('start'); onSalirPartida(); }}>Salir de la partida</button>
              <button className="btn btn-ghost" style={{ fontSize: '.8rem', padding: '.8rem 1.5rem' }} onClick={() => { snd('nav'); onSalirJuego(); }}>Salir del juego</button>
            </>
          )}
          <button className="btn btn-ghost" style={{ fontSize: '.78rem', padding: '.7rem 1.5rem' }} onClick={() => { snd('nav'); onSeguir(); }}>{avisoFinal ? 'Entendido' : 'Seguir jugando'}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
