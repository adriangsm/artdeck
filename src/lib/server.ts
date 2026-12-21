// Dirección del servidor propio de ArtDeck (Cloudflare Worker). Se configura en Ajustes.
let serverUrl: string | undefined;

export function setServerUrl(url: string | undefined) {
  const clean = url?.trim().replace(/\/+$/, '');
  // Solo Workers de Cloudflare con https (una copia de seguridad manipulada no puede desviar las peticiones).
  serverUrl = clean && /^https:\/\/[a-z0-9.-]+\.workers\.dev$/i.test(clean) ? clean : undefined;
}

export function getServerUrl(): string | undefined {
  return serverUrl;
}
