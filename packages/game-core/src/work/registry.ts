import type { WorkProvider } from '../behavior/types';
import type { WorkHandler } from './types';

const providers: WorkProvider[] = [];
const handlers = new Map<string, WorkHandler>();

export function registerWorkProvider(provider: WorkProvider): void {
  const index = providers.findIndex((item) => item.id === provider.id);

  if (index >= 0) {
    providers[index] = provider;
    return;
  }

  providers.push(provider);
}

export function workProviders(): readonly WorkProvider[] {
  return providers;
}

export function registerWorkHandler(handler: WorkHandler): void {
  handlers.set(handler.kind, handler);
}

export function workHandler(kind: string): WorkHandler | undefined {
  return handlers.get(kind);
}

export function clearWorkRegistry(): void {
  providers.length = 0;
  handlers.clear();
}
