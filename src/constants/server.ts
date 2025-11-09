export const signalingServer: string =
  import.meta.env.VITE_SIGNALING_URL ??
  (import.meta.env.DEV ? `${location.protocol}//${location.hostname}:3001` : "https://galleryapi.coisas-mais-estranhas.com.br");

export const iceServers: RTCIceServer[] = [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
];
