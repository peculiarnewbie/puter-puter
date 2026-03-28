import type { Member, ParticipantSource } from "../types";

export interface StoredManualParticipant {
  id: string;
  name: string;
  avatar: string | null;
  addedAt: number;
}

const STORAGE_KEY = "puter-puter.manualParticipants";

function canUseStorage(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

export function loadStoredParticipants(): StoredManualParticipant[] {
  if (!canUseStorage()) {
    return [];
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed.flatMap((item, index) => {
      if (
        !item ||
        typeof item !== "object" ||
        typeof item.id !== "string" ||
        typeof item.name !== "string" ||
        (item.avatar !== null && typeof item.avatar !== "string")
      ) {
        return [];
      }

      return [{
        id: item.id,
        name: item.name,
        avatar: item.avatar,
        addedAt: typeof item.addedAt === "number" ? item.addedAt : index,
      }];
    });
  } catch (error) {
    console.warn("Failed to load manual participants", error);
    return [];
  }
}

export function saveStoredParticipants(participants: StoredManualParticipant[]): void {
  if (!canUseStorage()) {
    return;
  }

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(participants));
  } catch (error) {
    console.warn("Failed to save manual participants", error);
  }
}

export function addParticipant(name: string): StoredManualParticipant {
  const trimmedName = name.trim();
  if (!trimmedName) {
    throw new Error("Participant name is required");
  }

  const participants = loadStoredParticipants();

  const duplicate = participants.some(
    (participant) => participant.name.toLowerCase() === trimmedName.toLowerCase(),
  );
  if (duplicate) {
    throw new Error(`"${trimmedName}" is already in the list`);
  }

  const nextParticipant = {
    id: crypto.randomUUID(),
    name: trimmedName,
    avatar: null,
    addedAt: Date.now(),
  };

  saveStoredParticipants([...participants, nextParticipant]);
  return nextParticipant;
}

export function removeParticipant(id: string): void {
  const participants = loadStoredParticipants();
  saveStoredParticipants(participants.filter((participant) => participant.id !== id));
}

export interface ManualParticipantSource extends ParticipantSource {
  kind: "manual";
  addParticipant(name: string): Promise<void>;
  removeParticipant(id: string): Promise<void>;
}

export function createManualParticipantSource(): ManualParticipantSource {
  return {
    kind: "manual",
    label: "Manual",
    async init() {
      return;
    },
    async listMembers() {
      return loadStoredParticipants().map((participant): Member => ({
        ...participant,
        enabled: true,
        addedAt: participant.addedAt,
      }));
    },
    supportsRefresh() {
      return false;
    },
    async addParticipant(name: string) {
      addParticipant(name);
    },
    async removeParticipant(id: string) {
      removeParticipant(id);
    },
  };
}
