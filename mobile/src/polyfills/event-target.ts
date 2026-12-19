import { Event, EventTarget } from "event-target-shim";

const runtimeGlobals = globalThis as unknown as Record<string, unknown>;

if (!runtimeGlobals.Event) runtimeGlobals.Event = Event;
if (!runtimeGlobals.EventTarget) runtimeGlobals.EventTarget = EventTarget;
