"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { CheckCircle2, Sparkles, Star } from "lucide-react";
import { Button } from "@workspace/ui/components/button";
import { usePublicPitch, useSubmitPublicVote } from "@/hooks/dashboard";
import { useSession } from "@/lib/better-auth/auth-client";
import type { EventCriterion } from "@workspace/shared/api";
import { ConnectionBanner } from "@/components/connection-banner";
import { showToast } from "@/components/toast";
import { isNetworkError } from "@/lib/api/client";
import {
  clearSavedEvaluatorEmail,
  readSavedEvaluatorEmail,
  saveEvaluatorEmail,
} from "@/lib/evaluator-email";

// Mismo límite que el esquema de voto (cliente y servidor).
const commentMaxLength = 500;

export default function VotingScreenPage() {
  const params = useParams<{ pitchId: string }>();
  const router = useRouter();
  const pitchId = params.pitchId;
  const [emailInput, setEmailInput] = useState("");
  const [evaluatorEmail, setEvaluatorEmail] = useState<string | null>(null);
  const [isChangingEmail, setIsChangingEmail] = useState(false);
  // Evita mostrar el formulario de correo antes de leer el correo guardado
  const [hasRestoredEmail, setHasRestoredEmail] = useState(false);
  const { data: sessionData, isPending: isLoadingSession } = useSession();
  const sessionUserEmail =
    sessionData?.user && typeof sessionData.user === "object" && "email" in sessionData.user
      ? String(sessionData.user.email ?? "").trim().toLowerCase()
      : null;
  const effectiveEvaluatorEmail = isChangingEmail
    ? null
    : evaluatorEmail || sessionUserEmail;
  const { data: pitch, isLoading, error, refetch: refetchPitch } = usePublicPitch(
    pitchId,
    effectiveEvaluatorEmail,
  );
  const { mutateAsync: submitVote, isPending, isSuccess, error: voteError } =
    useSubmitPublicVote();
  const [commentDraft, setCommentDraft] = useState<string | null>(null);
  const [scoreDrafts, setScoreDrafts] = useState<Record<string, number>>({});

  const criteria: EventCriterion[] = useMemo(() => pitch?.criteria ?? [], [pitch?.criteria]);
  const hasAlreadyVoted = Boolean(pitch?.hasVoted);
  // Evita redirigir dos veces (al enviar el voto y al refrescar el pitch ya votado)
  const hasLeftVoteScreenRef = useRef(false);
  const hasSavedVote = hasAlreadyVoted || isSuccess;
  const isVotingClosed = pitch?.eventStatus !== "OPEN" || pitch?.pitchStatus !== "OPEN";
  const canEditVote = !isVotingClosed && !hasSavedVote;
  const missingCriteriaCount = criteria.filter(
    (criterion) => !(scoreDrafts[criterion.id] ?? getSavedScoreFromVote(pitch?.currentVote, criterion.id)),
  ).length;
  const hasRatedAllCriteria = criteria.length > 0 && missingCriteriaCount === 0;
  const commentValue = commentDraft ?? pitch?.currentVote?.comment ?? "";

  useEffect(() => {
    if (isLoadingSession) {
      return;
    }

    setHasRestoredEmail(true);

    const emailFromUrl = new URLSearchParams(window.location.search)
      .get("evaluatorEmail")
      ?.trim()
      .toLowerCase();

    if (emailFromUrl) {
      // Guarda el correo que llega en el enlace para que este navegador lo recuerde
      // aunque luego se abra otro pitch o el QR sin el correo
      if (!sessionUserEmail) {
        saveEvaluatorEmail(emailFromUrl);
      }

      setEmailInput(emailFromUrl);
      setEvaluatorEmail(emailFromUrl);
      setIsChangingEmail(false);
      return;
    }

    if (sessionUserEmail) {
      setEmailInput(sessionUserEmail);
      setEvaluatorEmail(null);
      setIsChangingEmail(false);
      return;
    }

    const savedEmail = readSavedEvaluatorEmail();

    if (savedEmail) {
      setEmailInput(savedEmail);
      setEvaluatorEmail(savedEmail);
    }
  }, [isLoadingSession, sessionUserEmail]);

  function goToPitchList(eventId: string, email: string | null) {
    const query = email ? `?evaluatorEmail=${encodeURIComponent(email)}` : "";
    // replace: el botón atrás no vuelve a la pantalla de criterios
    router.replace(`/invitation/${eventId}${query}`);
  }

  // Un pitch ya votado no vuelve a mostrar los criterios: regresa a la lista de pitches
  useEffect(() => {
    if (!pitch?.hasVoted || hasLeftVoteScreenRef.current) {
      return;
    }

    hasLeftVoteScreenRef.current = true;
    showToast(`Ya votaste por ${pitch.name}. Elige otro pitch disponible.`, "info");
    goToPitchList(pitch.eventId, effectiveEvaluatorEmail);
    // goToPitchList solo usa router y valores ya listados
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pitch?.hasVoted, pitch?.name, pitch?.eventId, effectiveEvaluatorEmail]);

  function handleEmailSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedEmail = emailInput.trim().toLowerCase();

    if (!sessionUserEmail) {
      saveEvaluatorEmail(normalizedEmail);
    }

    setEvaluatorEmail(normalizedEmail);
    setIsChangingEmail(false);
    setCommentDraft(null);
    setScoreDrafts({});
    router.replace(`/vote/${pitchId}?evaluatorEmail=${encodeURIComponent(normalizedEmail)}`);
  }

  function clearEvaluatorEmail() {
    if (!sessionUserEmail) {
      clearSavedEvaluatorEmail();
    }

    setEvaluatorEmail(null);
    setEmailInput("");
    setIsChangingEmail(true);
    setCommentDraft(null);
    setScoreDrafts({});
    router.replace(`/vote/${pitchId}`);
  }

  function updateScore(key: string, value: number) {
    setScoreDrafts((current) => ({ ...current, [key]: value }));
  }

  function getSavedScore(criterionId: string) {
    if (!pitch?.currentVote) {
      return undefined;
    }

    const dynamicScore = pitch.currentVote.criteriaScores?.find(
      (score) => score.criterionId === criterionId,
    )?.score;

    if (dynamicScore) {
      return dynamicScore;
    }

    if (criterionId === "innovation") return pitch.currentVote.innovation;
    if (criterionId === "viability") return pitch.currentVote.viability;
    if (criterionId === "impact") return pitch.currentVote.impact;
    if (criterionId === "presentation") return pitch.currentVote.presentation;

    return undefined;
  }

  function getSelectedScore(criterionId: string) {
    return scoreDrafts[criterionId] ?? getSavedScore(criterionId);
  }

  function getRatingLabel(value?: number) {
    if (!value) {
      return "Sin evaluar";
    }

    return `${value}/5`;
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isVotingClosed || hasAlreadyVoted || !hasRatedAllCriteria) {
      return;
    }

    const normalizedEmail = effectiveEvaluatorEmail?.trim().toLowerCase() ?? "";

    if (!normalizedEmail) {
      return;
    }

    try {
      await submitVote({
        pitchId,
        evaluatorEmail: normalizedEmail,
        criteriaScores: criteria.map((criterion) => ({
          criterionId: criterion.id,
          score: getSelectedScore(criterion.id) as number,
        })),
        comment: (commentDraft ?? pitch?.currentVote?.comment ?? "").trim() || null,
      });
    } catch {
      // El pitch pudo cerrarse o el voto ya existir: refresca para mostrar el estado real.
      await refetchPitch();
      return;
    }

    saveEvaluatorEmail(normalizedEmail);
    hasLeftVoteScreenRef.current = true;
    showToast(`¡Voto enviado con éxito! Gracias por evaluar ${pitch?.name ?? "este pitch"}.`);

    if (pitch?.eventId) {
      goToPitchList(pitch.eventId, normalizedEmail);
      return;
    }

    setEvaluatorEmail(normalizedEmail);
    setIsChangingEmail(false);
    router.replace(`/vote/${pitchId}?evaluatorEmail=${encodeURIComponent(normalizedEmail)}`);
  }

  if (isLoadingSession || !hasRestoredEmail) {
    return (
      <main className="flex min-h-svh items-center justify-center bg-[#0d1526] text-[#8899aa]">
        Cargando votación...
      </main>
    );
  }

  if (isLoading) {
    return (
      <main className="flex min-h-svh items-center justify-center bg-[#0d1526] text-[#8899aa]">
        Cargando votación...
      </main>
    );
  }

  // Tras votar (o si ya votó) no se muestran los criterios mientras se redirige
  if (isSuccess || hasAlreadyVoted) {
    return (
      <main className="flex min-h-svh items-center justify-center bg-[#0d1526] px-6 text-center text-[#8899aa]">
        Voto registrado. Volviendo a los pitches...
      </main>
    );
  }

  // Solo muestra la pantalla de error si nunca se cargo el pitch.
  if (!pitch) {
    return (
      <main className="flex min-h-svh items-center justify-center bg-[#0d1526] px-6 text-center text-[#8899aa]">
        {isNetworkError(error)
          ? "Sin conexión. Revisa tu internet y vuelve a abrir el enlace."
          : "No encontramos este pitch. Revisa el enlace o escanea de nuevo el QR."}
      </main>
    );
  }

  if (!effectiveEvaluatorEmail) {
    return (
      <main className="flex min-h-svh items-center justify-center bg-[#0d1526] px-4 text-white">
        <form
          onSubmit={handleEmailSubmit}
          className="w-full max-w-md rounded-[24px] border border-[#263550] bg-[#121d30] p-6 shadow-[0_22px_60px_rgba(2,8,23,0.42)]"
        >
          <Image src="/logo.svg" alt="Pitch 4 Fun" width={110} height={46} className="h-11 w-auto" />
          <div className="mt-7 rounded-2xl border border-[#263550] bg-[#0d1526] p-4">
            <div className="text-xs font-bold uppercase italic tracking-[0.24em] text-[#83ce00]">
              {pitch.name}
            </div>
            <p className="mt-2 text-sm leading-6 text-[#a9b3c9]">
              {pitch.pitchStatus === "OPEN" && pitch.eventStatus === "OPEN"
                ? "Escribe tu correo para votar o cargar tu voto anterior."
                : "Este pitch está cerrado. Escribe tu correo para ver tu voto guardado."}
            </p>
          </div>
          <div className="mt-6">
            <label
              htmlFor="evaluator-email"
              className="text-[11px] font-bold uppercase italic tracking-[0.24em] text-[#83ce00]"
            >
              Correo electrónico
            </label>
            <input
              id="evaluator-email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              required
              value={emailInput}
              onChange={(event) => setEmailInput(event.target.value)}
              placeholder="tu@correo.com"
              className="mt-3 h-12 w-full rounded-2xl border border-[#263550] bg-[#0d1526] px-4 text-sm text-white outline-none placeholder:text-[#66738f] focus:border-[#83ce00]"
            />
          </div>
          <Button
            type="submit"
            className="mt-5 h-12 w-full rounded-full bg-[#83ce00] px-6 text-sm font-bold italic text-[#0d1526] hover:bg-[#a7ea2e]"
          >
            Continuar
          </Button>
        </form>
      </main>
    );
  }

  return (
    <main className="min-h-svh bg-[#0d1526] px-4 py-4 text-white md:px-8 md:py-6">
      <div className="mx-auto flex min-h-svh w-full max-w-[1440px] flex-col gap-4">
        <header className="flex flex-col gap-4 rounded-[20px] border border-[#263550] bg-[#121d30] px-5 py-4 shadow-[0_22px_60px_rgba(2,8,23,0.42)] md:flex-row md:items-center md:justify-between md:px-8">
          <div className="flex items-center gap-3">
            <Image src="/logo.svg" alt="Pitch 4 Fun" width={98} height={42} className="h-10 w-auto" />
            <div className="flex flex-col">
              <div className="flex items-center gap-2">
                <span className="text-sm text-[#263550]">/</span>
                <span className="text-xs font-bold uppercase italic tracking-[0.28em] text-[#83ce00]">
                  Votación
                </span>
              </div>
              <span className="text-sm text-[#8899aa]">
                {isVotingClosed
                  ? "La votación está cerrada. Tu voto queda en modo lectura."
                  : hasSavedVote
                  ? "Ya enviaste tu voto. No puede ser modificado."
                  : "Evalúa el pitch y envía tu voto."}
              </span>
            </div>
          </div>

          <div className="inline-flex items-center gap-2 rounded-full border border-[#263550] bg-[#0d1526] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#83ce00]">
            {pitch.name}
          </div>
        </header>

        <div className="grid gap-4 xl:grid-cols-[380px_minmax(0,1fr)]">
          <aside className="rounded-[24px] border border-[#263550] bg-[#1a2640] p-6 shadow-[0_18px_45px_rgba(2,8,23,0.35)]">
            <div
              className="inline-flex rounded-full px-3 py-1 text-[11px] font-bold uppercase italic tracking-[0.24em] text-[#83ce00]"
              style={{ backgroundColor: `${pitch.color}22` }}
            >
              Proyecto a evaluar
            </div>
            <h1 className="mt-5 text-4xl font-black tracking-tight text-white">
              {pitch.name}
            </h1>
            <p className="mt-4 text-sm leading-7 text-[#a9b3c9]">
              {pitch.description}
            </p>
            <div className="mt-6 rounded-2xl border border-dashed border-[#263550] bg-[#0d1526] px-4 py-4 text-sm leading-6 text-[#8899aa]">
              {isVotingClosed
                ? "La votación para este pitch ya está cerrada. Puedes ver las estrellas y el comentario guardados, pero no modificarlos."
                : hasSavedVote
                  ? "Este correo ya registró un voto para este pitch. Tu evaluación ya está registrada y no puede cambiarse."
                  : "Tu voto cuenta una sola vez por correo electrónico. Toma unos segundos para evaluar de forma honesta cada criterio."}
            </div>
            <button
              type="button"
              onClick={clearEvaluatorEmail}
              className="mt-4 text-xs font-semibold text-[#83ce00] underline-offset-4 hover:underline"
            >
              {effectiveEvaluatorEmail}
            </button>
          </aside>

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div className="grid gap-4 md:grid-cols-2">
              {criteria.map((criterion) => (
                <section
                  key={criterion.id}
                  className="rounded-[24px] border border-[#263550] bg-[#1a2640] p-6 shadow-[0_18px_45px_rgba(2,8,23,0.35)]"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase italic tracking-[0.24em] text-[#83ce00]">
                      <Sparkles className="size-4 text-[#8899aa]" />
                      {criterion.label}
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="rounded-full border border-[#263550] bg-[#0d1526] px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#83ce00]">
                        {criterion.weight}%
                      </span>
                      <span className="text-sm text-[#a9b3c9]">
                        {getRatingLabel(getSelectedScore(criterion.id))}
                      </span>
                    </div>
                  </div>
                  <div className="mt-6 flex items-center gap-2">
                    {[1, 2, 3, 4, 5].map((value) => {
                      const selectedScore = getSelectedScore(criterion.id) ?? 0;
                      const selected = selectedScore >= value;

                      return (
                        <button
                          key={value}
                          type="button"
                          onClick={() => updateScore(criterion.id, value)}
                          disabled={!canEditVote}
                          aria-label={`Calificar ${criterion.label} con ${value} estrellas`}
                          className="rounded-md p-1 transition hover:bg-[#263550] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-transparent"
                        >
                          <Star
                            className={`size-7 ${
                              selected
                                ? "fill-[#a7ea2e] text-[#a7ea2e]"
                                : "fill-transparent text-[#66738f]"
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>

            <section className="rounded-[24px] border border-[#263550] bg-[#1a2640] p-6 shadow-[0_18px_45px_rgba(2,8,23,0.35)]">
              <label
                htmlFor="comment"
                className="text-[11px] font-bold uppercase italic tracking-[0.24em] text-[#8899aa]"
              >
                Comentario (opcional)
              </label>
              <textarea
                id="comment"
                value={commentValue}
                onChange={(event) => setCommentDraft(event.target.value)}
                placeholder="¿Qué le dirías al equipo sobre su solución?"
                disabled={!canEditVote}
                maxLength={commentMaxLength}
                className="mt-4 min-h-28 w-full rounded-2xl border border-[#263550] bg-[#0d1526] px-4 py-3 text-sm text-white outline-none placeholder:text-[#66738f]"
              />
              <div className="mt-2 text-right text-xs text-[#8899aa]">
                {commentValue.length}/{commentMaxLength}
              </div>
            </section>

            <ConnectionBanner isOffline={Boolean(error)} />

            {voteError && (
              <div className="rounded-2xl border border-[#5a2433] bg-[#2a1018] p-3 text-sm text-[#ff8cab]">
                {getVoteErrorMessage(voteError.message)}
              </div>
            )}

            {isSuccess && (
              <div className="rounded-2xl border border-[#263550] bg-[#121d30] p-4 text-sm text-[#83ce00]">
                <div className="inline-flex items-center gap-2">
                  <CheckCircle2 className="size-4" />
                  Voto guardado. Tu evaluación ya está registrada.
                </div>
              </div>
            )}

            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  const query = effectiveEvaluatorEmail
                    ? `?evaluatorEmail=${encodeURIComponent(effectiveEvaluatorEmail)}`
                    : "";

                  router.push(`/invitation/${pitch.eventId}${query}`);
                }}
                className="h-12 rounded-full border-[#263550] bg-transparent px-6 text-sm font-bold text-white hover:bg-[#1a2640] hover:text-white"
              >
                Ver pitches
              </Button>
              <Button
                type="submit"
                disabled={isPending || isVotingClosed || hasSavedVote || !hasRatedAllCriteria}
                className="h-12 rounded-full bg-[#83ce00] px-6 text-sm font-bold italic text-[#0d1526] hover:bg-[#a7ea2e]"
              >
                {isVotingClosed
                  ? "Pitch cerrado"
                  : isPending
                  ? "Guardando..."
                  : hasSavedVote
                    ? "Voto enviado"
                    : !hasRatedAllCriteria
                      ? `Califica todos los criterios (${missingCriteriaCount} pendiente${missingCriteriaCount === 1 ? "" : "s"})`
                      : "Enviar voto"}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </main>
  );
}

type SavedVote = {
  criteriaScores?: Array<{ criterionId: string; score: number }> | null;
  innovation?: number;
  viability?: number;
  impact?: number;
  presentation?: number;
} | null | undefined;

// Lee el puntaje guardado de un criterio a partir del voto existente.
function getSavedScoreFromVote(vote: SavedVote, criterionId: string) {
  if (!vote) return undefined;
  const dynamicScore = vote.criteriaScores?.find((score) => score.criterionId === criterionId)?.score;
  if (dynamicScore) return dynamicScore;
  if (criterionId === "innovation") return vote.innovation;
  if (criterionId === "viability") return vote.viability;
  if (criterionId === "impact") return vote.impact;
  if (criterionId === "presentation") return vote.presentation;
  return undefined;
}

// Traduce los errores del backend a mensajes claros para el votante.
function getVoteErrorMessage(message: string) {
  const normalized = message.toLowerCase();
  if (normalized.includes("sin conexion")) {
    return "Sin conexión. Revisa tu internet y vuelve a enviar: tus calificaciones se mantienen.";
  }
  if (
    normalized.includes("500") ||
    normalized.includes("at most") ||
    normalized.includes("string must contain")
  ) {
    return "Tu comentario puede tener como máximo 500 caracteres.";
  }
  if (normalized.includes("closed") || normalized.includes("not found")) {
    return "La votación de este pitch está cerrada.";
  }
  if (normalized.includes("already voted") || normalized.includes("ya has votado")) {
    return "Ya votaste por este pitch con este correo.";
  }
  if (normalized.includes("email")) {
    return "Revisa tu correo electrónico e intenta de nuevo.";
  }
  return "No pudimos guardar tu voto. Intenta de nuevo.";
}
