import {
  type Entity,
  type EntityId,
  type WorldEvent,
  type WorldSnapshot,
} from "@ai-civ/shared";

/**
 * Event helpers. The engine owns a bounded event log: recent events are kept
 * in the snapshot, total emission count grows forever. Full-history storage
 * (for replay/analytics) is a later prompt's concern.
 *
 * Event ids are derived from tick + total emission count, so they are
 * deterministic and unique per world without hidden module state.
 */

export function appendEvent(
  world: WorldSnapshot,
  draft: Omit<WorldEvent, "id">,
  maxLogSize: number,
): WorldEvent {
  const id = `e${world.time.tick.toString(36)}-${(world.totalEventsEmitted + 1).toString(36)}`;
  const event: WorldEvent = { ...draft, id };
  world.eventLog.push(event);
  world.totalEventsEmitted += 1;
  if (world.eventLog.length > maxLogSize) {
    world.eventLog.splice(0, world.eventLog.length - maxLogSize);
  }
  return event;
}

export function getRecentEvents(world: Readonly<WorldSnapshot>, count: number): WorldEvent[] {
  if (count <= 0) return [];
  return world.eventLog.slice(-count);
}

export function eventsForEntity(
  world: Readonly<WorldSnapshot>,
  entityId: EntityId,
): WorldEvent[] {
  return world.eventLog.filter(
    (e) => e.subjectId === entityId || e.relatedEntityIds?.includes(entityId),
  );
}

export function findEntity(world: Readonly<WorldSnapshot>, id: EntityId): Entity | undefined {
  return world.entities[id];
}
