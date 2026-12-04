import { useEffect, useState } from "react";
import { api } from "../api";

/** Master for redeem sounds, redeem video audio, and action audio on the overlay. */
export function AlertVolumeControl({ volume }: { volume: number }) {
  const saved = Math.round(Math.min(1, Math.max(0, volume)) * 100);
  const [level, setLevel] = useState(saved);
  const [error, setError] = useState("");

  useEffect(() => {
    setLevel(saved);
  }, [saved]);

  const commit = (next: number): void => {
    if (!Number.isFinite(next) || next === saved) return;
    setError("");
    void api()
      ?.saveAlertVolume(next / 100)
      .catch((err: unknown) => {
        setLevel(saved);
        setError(err instanceof Error ? err.message : "Could not save alert volume.");
      });
  };

  return (
    <div className="reward-editor" data-testid="alert-volume-control">
      <label>
        Alert volume {level}
        <input
          type="range"
          min={0}
          max={100}
          data-testid="alert-volume"
          value={level}
          onChange={(event) => setLevel(Number(event.target.value))}
          onPointerUp={(event) => commit(Number(event.currentTarget.value))}
          onKeyUp={(event) => commit(Number(event.currentTarget.value))}
          onBlur={(event) => commit(Number(event.currentTarget.value))}
        />
      </label>
      <p className="form-note">
        This scales redeem sounds, redeem video audio, and action sounds on the one /overlay browser source. Each redeem or action keeps its own level. 100% is that level unchanged. OBS uses that source's fader. The chat chime stays in the app.
      </p>
      {error ? <p className="form-error">{error}</p> : null}
    </div>
  );
}
