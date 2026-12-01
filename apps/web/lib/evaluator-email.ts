// Recuerda el correo del votante en este navegador.
// Se guarda en localStorage y en una cookie: algunos navegadores integrados en apps
// (lectores QR, WebView de Android) bloquean localStorage o lo borran al salir,
// y la cookie sirve de respaldo. Todo acceso va en try/catch para no romper la página.

const storageKey = "pitch-evaluator-email";
const cookieName = "pitch_evaluator_email";
const cookieMaxAgeSeconds = 60 * 60 * 24 * 365;

function readCookie(): string | null {
  try {
    const prefix = `${cookieName}=`;
    const entry = document.cookie
      .split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith(prefix));

    return entry ? decodeURIComponent(entry.slice(prefix.length)) : null;
  } catch {
    return null;
  }
}

function writeCookie(value: string, maxAgeSeconds: number) {
  try {
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${cookieName}=${encodeURIComponent(value)}; Max-Age=${maxAgeSeconds}; Path=/; SameSite=Lax${secure}`;
  } catch {
    // Cookies bloqueadas: no hay más respaldo posible
  }
}

export function readSavedEvaluatorEmail(): string | null {
  let fromStorage: string | null = null;

  try {
    fromStorage = window.localStorage.getItem(storageKey);
  } catch {
    fromStorage = null;
  }

  const email = (fromStorage ?? readCookie())?.trim().toLowerCase() || null;

  // Si solo quedaba en uno de los dos, vuelve a guardarlo en ambos
  if (email && (!fromStorage || !readCookie())) {
    saveEvaluatorEmail(email);
  }

  return email;
}

export function saveEvaluatorEmail(email: string) {
  try {
    window.localStorage.setItem(storageKey, email);
  } catch {
    // localStorage no disponible: queda la cookie
  }

  writeCookie(email, cookieMaxAgeSeconds);
}

export function clearSavedEvaluatorEmail() {
  try {
    window.localStorage.removeItem(storageKey);
  } catch {
    // localStorage no disponible
  }

  writeCookie("", 0);
}
