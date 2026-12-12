import type { BoardSnapshot, WorkspaceCard, WorkspaceList } from "@/lib/api/workspace";

export interface CardMove {
  cardId: string;
  listId: string;
  beforeId: string | null;
  afterId: string | null;
}

export interface ListMove {
  listId: string;
  beforeId: string | null;
  afterId: string | null;
}

export function cardsByList(snapshot: BoardSnapshot): Map<string, WorkspaceCard[]> {
  const grouped = new Map<string, WorkspaceCard[]>();

  for (const list of snapshot.lists) {
    grouped.set(list.id, []);
  }

  for (const card of snapshot.cards) {
    const cards = grouped.get(card.listId);

    if (cards) {
      cards.push(card);
    }
  }

  return grouped;
}

function insertionIndex(
  items: Array<{ id: string }>,
  beforeId: string | null,
  afterId: string | null,
): number {
  if (beforeId !== null) {
    const index = items.findIndex((item) => item.id === beforeId);

    if (index >= 0) {
      return index + 1;
    }
  }

  if (afterId !== null) {
    const index = items.findIndex((item) => item.id === afterId);

    if (index >= 0) {
      return index;
    }
  }

  return items.length;
}

export function moveBounds(
  items: Array<{ id: string }>,
  index: number,
  movingId?: string,
): { beforeId: string | null; afterId: string | null } {
  const filtered = movingId ? items.filter((item) => item.id !== movingId) : items;
  const clamped = Math.max(0, Math.min(index, filtered.length));

  return {
    beforeId: clamped > 0 ? (filtered[clamped - 1]?.id ?? null) : null,
    afterId: filtered[clamped]?.id ?? null,
  };
}

export function applyCardMove(snapshot: BoardSnapshot, move: CardMove): BoardSnapshot {
  const grouped = cardsByList(snapshot);
  const moving = snapshot.cards.find((card) => card.id === move.cardId);

  if (!moving) {
    return snapshot;
  }

  for (const cards of grouped.values()) {
    const index = cards.findIndex((card) => card.id === move.cardId);

    if (index >= 0) {
      cards.splice(index, 1);
    }
  }

  const targetCards = grouped.get(move.listId);

  if (!targetCards) {
    return snapshot;
  }

  const index = insertionIndex(targetCards, move.beforeId, move.afterId);
  const updated: WorkspaceCard = { ...moving, listId: move.listId };

  targetCards.splice(index, 0, updated);

  const orderedCards = snapshot.lists.flatMap((list) => grouped.get(list.id) ?? []);

  return {
    ...snapshot,
    cards: orderedCards.some((card) => card.id === updated.id) ? orderedCards : snapshot.cards,
  };
}

export function applyListMove(snapshot: BoardSnapshot, move: ListMove): BoardSnapshot {
  const moving = snapshot.lists.find((list) => list.id === move.listId);

  if (!moving) {
    return snapshot;
  }

  const remaining = snapshot.lists.filter((list) => list.id !== move.listId);
  const index = insertionIndex(remaining, move.beforeId, move.afterId);
  const updated: WorkspaceList = { ...moving };
  const lists = [...remaining];

  lists.splice(index, 0, updated);

  return { ...snapshot, lists };
}
