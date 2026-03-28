interface SpinButtonProps {
  onClick: () => void;
  disabled: boolean;
  isSpinning: boolean;
  label?: string;
  activeLabel?: string;
}

export default function SpinButton(props: SpinButtonProps) {
  return (
    <button
      class="spin-btn"
      classList={{ "spin-btn-spinning": props.isSpinning }}
      onClick={props.onClick}
      disabled={props.disabled}
    >
      {props.isSpinning ? (props.activeLabel ?? "Spinning...") : (props.label ?? "Spin!")}
    </button>
  );
}
