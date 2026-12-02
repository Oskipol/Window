import GpuHint from "./GpuHint";
type Props = {
  calibrated: boolean;
  onStart: () => void;
  onSkipCalibration: () => void;
};

export default function StartScreen({ calibrated, onStart, onSkipCalibration }: Props) {
  return (
    <div className="overlay">
      <div className="card">
        <h1>Wirtualne okno</h1>
        <p>
          Kamerka śledzi Twoją głowę, a obraz zmienia perspektywę tak, jakby monitor był oknem
          z prawdziwą przestrzenią za szybą. Rusz głową, a zobaczysz, co jest za rogiem.
        </p>
        <p className="muted">Obraz z kamerki jest przetwarzany tylko na Twoim komputerze i nigdzie nie jest wysyłany.</p>
                <div className="row">
          {calibrated ? (
            <>
              <button className="btn primary" onClick={onSkipCalibration}>
                Start
              </button>
              <button className="btn" onClick={onStart}>
                Kalibruj od nowa
              </button>
            </>
          ) : (
            <button className="btn primary" onClick={onStart}>
              Włącz kamerę i skalibruj
            </button>
          )}
          <GpuHint/>
        </div>
        {calibrated && <p className="muted small">Używam zapisanej kalibracji z poprzedniej wizyty.</p>}
        {calibrated && <p className="muted small">Masz zapisaną kalibrację z poprzedniej wizyty.</p>}
      </div>
    </div>
  );
}