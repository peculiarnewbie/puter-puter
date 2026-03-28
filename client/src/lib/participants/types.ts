export interface Member {
  id: string;
  name: string;
  avatar: string | null;
  enabled: boolean;
  addedAt?: number;
}

export type SortMode = "added" | "alpha";

export type GameMode = "wheel" | "race";

export type ParticipantSourceKind = "discord" | "manual";

export interface ParticipantSourceState {
  kind: ParticipantSourceKind;
  label: string;
  canRefresh: boolean;
}

export interface ParticipantSource {
  kind: ParticipantSourceKind;
  label: string;
  init(): Promise<void>;
  listMembers(currentMembers: Member[]): Promise<Member[]>;
  supportsRefresh(): boolean;
}
