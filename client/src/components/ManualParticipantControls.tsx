import { createSignal } from "solid-js";

interface ManualParticipantControlsProps {
  onAdd: (name: string) => Promise<void>;
}

export default function ManualParticipantControls(props: ManualParticipantControlsProps) {
  const [name, setName] = createSignal("");
  const [submitting, setSubmitting] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();

    const trimmedName = name().trim();
    if (!trimmedName) {
      setError("Enter a name");
      return;
    }

    try {
      setSubmitting(true);
      setError(null);
      await props.onAdd(trimmedName);
      setName("");
    } catch (submitError) {
      console.error("Failed to add participant", submitError);
      setError(
        submitError instanceof Error ? submitError.message : "Could not add participant",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form class="manual-controls" onSubmit={handleSubmit}>
      <input
        class="manual-input"
        type="text"
        value={name()}
        onInput={(event) => {
          setName(event.currentTarget.value);
          if (error()) {
            setError(null);
          }
        }}
        placeholder="Add a participant"
        aria-label="Participant name"
      />
      <button class="manual-add-btn" type="submit" disabled={submitting()}>
        Add
      </button>
      {error() ? <div class="manual-error">{error()}</div> : null}
    </form>
  );
}
