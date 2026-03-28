import type { GameMode } from "../lib/participants/types";

interface ModeSelectorProps {
  mode: GameMode;
  onModeChange: (mode: GameMode) => void;
  disabled: boolean;
}

export default function ModeSelector(props: ModeSelectorProps) {
  return (
    <div class="mode-selector">
      <button
        class="mode-btn"
        classList={{ "mode-btn-active": props.mode === "wheel" }}
        onClick={() => props.onModeChange("wheel")}
        disabled={props.disabled}
      >
        Wheel
      </button>
      <button
        class="mode-btn"
        classList={{ "mode-btn-active": props.mode === "race" }}
        onClick={() => props.onModeChange("race")}
        disabled={props.disabled}
      >
        Race
      </button>
    </div>
  );
}
