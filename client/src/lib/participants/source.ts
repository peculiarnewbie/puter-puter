import { createDiscordParticipantSource, DiscordUnavailableError } from "./providers/discord";
import { createManualParticipantSource } from "./providers/manual";
import type { ParticipantSource, ParticipantSourceState } from "./types";

export type ResolvedParticipantSource = {
  source: ParticipantSource;
  state: ParticipantSourceState;
};

export function getParticipantSourceState(source: ParticipantSource): ParticipantSourceState {
  return {
    kind: source.kind,
    label: source.label,
    canRefresh: source.supportsRefresh(),
  };
}

export function createManualResolvedSource(): ResolvedParticipantSource {
  const source = createManualParticipantSource();
  return {
    source,
    state: getParticipantSourceState(source),
  };
}

export async function resolveParticipantSource(): Promise<ResolvedParticipantSource> {
  const discordSource = createDiscordParticipantSource();

  try {
    await discordSource.init();
    return {
      source: discordSource,
      state: getParticipantSourceState(discordSource),
    };
  } catch (error) {
    if (error instanceof DiscordUnavailableError) {
      return createManualResolvedSource();
    }

    throw error;
  }
}
