"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Check, ChevronDown } from "lucide-react";
import { Button } from "@workspace/ui/components/button";
import { usePublicEventInvitation } from "@/hooks/dashboard";
import { useSession } from "@/lib/better-auth/auth-client";
import { ConnectionBanner } from "@/components/connection-banner";
import { isNetworkError } from "@/lib/api/client";
import {
  clearSavedEvaluatorEmail,
  readSavedEvaluatorEmail,
  saveEvaluatorEmail,
} from "@/lib/evaluator-email";
import {
  ArrowLeft,
} from "lucide-react";


export default function EventInvitationPage() {
  const params = useParams<{ eventId: string }>();
  const router = useRouter();
  const eventId = params.eventId;
  const { data: sessionData, isPending: isLoadingSession } = useSession();
  const [emailInput, setEmailInput] = useState("");
  const [evaluatorEmail, setEvaluatorEmail] = useState<string | null>(null);
  const [isChangingEmail, setIsChangingEmail] = useState(false);
  const [isShowingMyVotes, setIsShowingMyVotes] = useState(false);
  // Evita mostrar el formulario de correo antes de leer el correo guardado
  const [hasRestoredEmail, setHasRestoredEmail] = useState(false);
  const sessionUserEmail =
    sessionData?.user && typeof sessionData.user === "object" && "email" in sessionData.user
      ? String(sessionData.user.email ?? "").trim().toLowerCase()
      : null;
  const effectiveEvaluatorEmail = isChangingEmail
    ? null
    : evaluatorEmail || sessionUserEmail;
  const evaluatorEmailQuery = effectiveEvaluatorEmail
    ? `?evaluatorEmail=${encodeURIComponent(effectiveEvaluatorEmail)}`
    : "";
  const { data: invitation, isLoading, error } = usePublicEventInvitation(
    eventId,
    effectiveEvaluatorEmail,
  );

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

  function handleEmailSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedEmail = emailInput.trim().toLowerCase();

    if (!sessionUserEmail) {
      saveEvaluatorEmail(normalizedEmail);
    }

    setEvaluatorEmail(normalizedEmail);
    setIsChangingEmail(false);
    router.replace(`/invitation/${eventId}?evaluatorEmail=${encodeURIComponent(normalizedEmail)}`);
  }

  function clearEvaluatorEmail() {
    if (!sessionUserEmail) {
      clearSavedEvaluatorEmail();
    }

    setEmailInput("");
    setEvaluatorEmail(null);
    setIsChangingEmail(true);
    router.replace(`/invitation/${eventId}`);
  }

  if (isLoading || isLoadingSession || !hasRestoredEmail) {
    return (
      <main className="flex min-h-svh items-center justify-center bg-[#0d1526] text-[#8899aa]">
        Cargando invitación...
      </main>
    );
  }

  // Un fallo puntual del sondeo no debe ocultar datos ya cargados
  if (!invitation) {
    return (
      <main className="flex min-h-svh items-center justify-center bg-[#0d1526] px-6 text-center text-[#8899aa]">
        {isNetworkError(error)
          ? "Sin conexión. Revisa tu internet y vuelve a abrir el enlace."
          : "No encontramos este evento. Revisa el enlace o escanea de nuevo el QR."}
      </main>
    );
  }

  const votingOpen = invitation.status === "OPEN";
  // El votante solo ve los pitches que puede votar ahora mismo
  const openPitches = votingOpen
    ? invitation.pitches.filter((pitch) => pitch.status === "OPEN")
    : [];
  // Todos los pitches que este correo ya voto, abiertos o cerrados
  const votedPitches = invitation.pitches.filter((pitch) => pitch.hasVoted);

  if (!effectiveEvaluatorEmail) {
    return (
      <main className="flex min-h-svh items-center justify-center bg-[#0d1526] px-4 text-white">
        <form
          onSubmit={handleEmailSubmit}
          className="w-full max-w-md rounded-[24px] border border-[#263550] bg-[#121d30] p-6 shadow-[0_22px_60px_rgba(2,8,23,0.42)]"
        >
          <Image src="/logo.svg" alt="Pitch 4 Fun" width={110} height={46} className="h-11 w-auto" />
          <h1 className="mt-8 text-2xl font-black tracking-tight text-white">
            {invitation.name}
          </h1>
          <p className="mt-2 text-sm leading-6 text-[#a9b3c9]">
            Ingresa tu correo para votar. Solo se usa para registrar un voto por pitch.
          </p>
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
    <main className="min-h-svh bg-[#0d1526] px-4 py-10 text-white">
      <div className="mx-auto flex min-h-[calc(100svh-5rem)] max-w-[1440px] items-center justify-center">
        <section className="w-full max-w-[920px] overflow-hidden rounded-[24px] border border-[#263550] bg-[#1a2640] shadow-[0_20px_60px_rgba(2,8,23,0.42)]">
          <div className="border-b border-[#263550] bg-[linear-gradient(135deg,#1a2640_0%,#0d1526_55%,#121d30_100%)] px-8 py-10">
            <div className="flex items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  asChild
                  variant="outline"
                  className="rounded-full border-[#263550] bg-[#0d1526] text-white hover:bg-[#1a2640] hover:text-white"
                >
                  <Link href="/">
                    <ArrowLeft className="size-4" />
                    Salir
                  </Link>
                </Button>
              </div>
              <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase italic tracking-[0.28em] text-[#83ce00]">
                <span>PITCH 4 FUN</span>
              </div>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-[#263550] bg-[#0d1526] px-4 py-3 text-sm">
              <span className="text-[#a9b3c9]">
                Votando como{" "}
                <span className="break-all font-semibold text-white">
                  {effectiveEvaluatorEmail}
                </span>
              </span>
              <button
                type="button"
                onClick={clearEvaluatorEmail}
                className="font-semibold text-[#83ce00] underline underline-offset-4 hover:text-[#a7ea2e]"
              >
                ¿No eres tú? Cambiar correo
              </button>
            </div>
            <h1 className="mt-6 text-3xl font-black tracking-tight text-white">
              {invitation.name}
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-[#a9b3c9]">
              Vota por el pitch que se está presentando. Puedes votar una vez por pitch.
            </p>
          </div>

          <div className="px-8 py-8">
            <ConnectionBanner isOffline={Boolean(error)} className="mb-4" />
            <div className="grid gap-4 md:grid-cols-2">
              {openPitches.length === 0 ? (
                <div className="rounded-2xl border border-[#263550] bg-[#0d1526] px-5 py-8 text-center text-sm leading-6 text-[#a9b3c9] md:col-span-2">
                  {votingOpen ? (
                    <>
                      <p className="font-semibold text-white">No hay un pitch abierto en este momento.</p>
                      <p className="mt-1">Esta pantalla se actualiza sola cuando se abra el siguiente pitch.</p>
                    </>
                  ) : (
                    <>
                      <p className="font-semibold text-white">La votación de este evento terminó.</p>
                      <p className="mt-1">Gracias por participar.</p>
                    </>
                  )}
                </div>
              ) : (
                openPitches.map((pitch) => {
                  const canOpenPitch = votingOpen && pitch.status === "OPEN";
                  const hasVoted = Boolean(pitch.hasVoted);

                  return (
                    <article
                      key={pitch.id}
                      className={`rounded-2xl border bg-[#0d1526] p-5 ${
                        hasVoted ? "border-[#83ce00]/40" : "border-[#263550]"
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        {hasVoted ? (
                          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#83ce00]/40 bg-[#83ce00]/10 px-3 py-1 text-[11px] font-bold uppercase italic tracking-[0.24em] text-[#83ce00]">
                            <Check className="size-3.5" strokeWidth={3} />
                            Votado
                          </div>
                        ) : null}
                        {/* Un pitch votado y abierto solo muestra "Votado"; si se cerro, tambien "Cerrado" */}
                        {hasVoted && canOpenPitch ? null : (
                          <div
                            className={`inline-flex rounded-full px-3 py-1 text-[11px] font-bold uppercase italic tracking-[0.24em] ${
                              canOpenPitch
                                ? "text-[#83ce00]"
                                : "text-[#ff6b6b]"
                            }`}
                            style={{
                              backgroundColor:
                                canOpenPitch
                                  ? `${pitch.color}22`
                                  : "#ff6b6b22",
                            }}
                          >
                            {canOpenPitch ? "Disponible" : "Cerrado"}
                          </div>
                        )}
                      </div>
                      <h2 className="mt-4 text-xl font-bold text-white">{pitch.name}</h2>
                      <p
                        className="mt-3 text-sm leading-6 text-[#a9b3c9]"
                        style={{
                          display: "-webkit-box",
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: "vertical",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "normal",
                        }}
                      >
                        {pitch.description}
                      </p>
                      <div className="mt-5">
                        {hasVoted ? (
                          <Button
                            type="button"
                            variant="outline"
                            className="h-11 w-full rounded-full border-[#263550] bg-transparent text-sm font-bold text-[#a9b3c9] disabled:opacity-100"
                            disabled
                          >
                            Ya votaste
                          </Button>
                        ) : canOpenPitch ? (
                          <Button
                            asChild
                            className="h-11 w-full rounded-full bg-[#83ce00] text-sm font-bold italic text-[#0d1526] hover:bg-[#a7ea2e]"
                          >
                            <Link href={`/vote/${pitch.id}${evaluatorEmailQuery}`}>
                              Ver pitch
                            </Link>
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            className="h-11 w-full rounded-full bg-[#83ce00] text-sm font-bold italic text-[#0d1526] hover:bg-[#a7ea2e]"
                            disabled
                          >
                            Ver pitch
                          </Button>
                        )}
                      </div>
                    </article>
                  );
                })
              )}
            </div>

            {votedPitches.length > 0 ? (
              <div className="mt-6 border-t border-[#263550] pt-6">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsShowingMyVotes((current) => !current)}
                  aria-expanded={isShowingMyVotes}
                  className="h-11 w-full rounded-full border-[#263550] bg-transparent text-sm font-bold text-white hover:bg-[#1a2640] hover:text-white aria-expanded:bg-transparent aria-expanded:text-white"
                >
                  {isShowingMyVotes ? "Ocultar mis votos" : `Ver mis votos (${votedPitches.length})`}
                  <ChevronDown
                    className={`size-4 transition-transform ${isShowingMyVotes ? "rotate-180" : ""}`}
                  />
                </Button>

                {isShowingMyVotes ? (
                  <ul className="mt-4 divide-y divide-[#263550] overflow-hidden rounded-2xl border border-[#263550] bg-[#0d1526]">
                    {votedPitches.map((pitch) => {
                      const isClosed = !votingOpen || pitch.status !== "OPEN";

                      return (
                        <li key={pitch.id} className="flex items-center justify-between gap-3 px-4 py-3">
                          <span className="flex min-w-0 items-center gap-2">
                            <Check className="size-4 shrink-0 text-[#83ce00]" strokeWidth={3} aria-label="Votado" />
                            <span className="truncate text-sm font-semibold text-white">
                              {pitch.name}
                            </span>
                          </span>
                          <span
                            className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase italic tracking-[0.2em] ${
                              isClosed ? "bg-[#ff6b6b22] text-[#ff6b6b]" : "bg-[#83ce00]/10 text-[#83ce00]"
                            }`}
                          >
                            {isClosed ? "Cerrado" : "Disponible"}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </div>
            ) : null}
          </div>
        </section>
      </div>
    </main>
  );
}
