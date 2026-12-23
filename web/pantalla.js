// Evita que la pantalla se apague mientras alguien escanea el QR o maneja la pipa.
let candado = null, hace_falta = false;

export async function pantallaEncendida(si) {
  hace_falta = si;
  if (!si) { candado?.release(); candado = null; return; }
  if (candado || document.hidden || !navigator.wakeLock) return;
  try {
    const nuevo = await navigator.wakeLock.request("screen");
    if (!hace_falta || candado) { nuevo.release(); return; }
    candado = nuevo;
    nuevo.addEventListener("release", () => { if (candado === nuevo) candado = null; });
  } catch { /* con poca batería el aparato puede decir que no */ }
}
// Al cambiar de pestaña el aparato suelta el candado; al volver se pide otra vez.
document.addEventListener("visibilitychange", () => { if (hace_falta) pantallaEncendida(true); });
