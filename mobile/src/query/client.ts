import { QueryClient } from "@tanstack/react-query";
export const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 2, refetchOnReconnect: true }, mutations: { retry: false } } });
export const environmentQueryKey = (userId: string, environment: string, environmentId: string, resource: string) => ["v1", userId, environment, environmentId, resource] as const;
