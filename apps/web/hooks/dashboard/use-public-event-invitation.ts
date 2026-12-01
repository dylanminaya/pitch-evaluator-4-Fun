"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { shouldRetryRequest } from "@/lib/api/client";
import { getPublicEventInvitation } from "@/lib/dashboard-api";

export function usePublicEventInvitation(eventId?: string, evaluatorEmail?: string | null) {
  return useQuery({
    queryKey: ["public-event-invitation", eventId, evaluatorEmail ?? null],
    queryFn: () => getPublicEventInvitation(eventId!, evaluatorEmail),
    // Al cargar el correo guardado no vuelve a la pantalla de carga
    placeholderData: keepPreviousData,
    enabled: Boolean(eventId),
    refetchInterval: 5000,
    // apiFetch no expone el status HTTP; un solo reintento evita esperas largas en 404
    retry: shouldRetryRequest,
  });
}
