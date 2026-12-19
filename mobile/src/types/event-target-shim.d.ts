declare module "event-target-shim" {
  export const Event: new (...args: unknown[]) => object;
  export const EventTarget: new (...args: unknown[]) => object;
}
