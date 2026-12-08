export const SCREEN_SHARE_UNAVAILABLE =
  "Kivinjari hiki hakiruhusu kushare skrini ya simu moja kwa moja. Hili linahitaji app ya simu yenye ruhusa maalum ya kushare skrini; kamera haiwezi kuonyesha skrini yako.";

// Keep this separate from camera capture: changing sources requires consent.
export async function requestScreenStream(
  devices: Pick<MediaDevices, "getDisplayMedia"> | undefined,
): Promise<MediaStream> {
  if (!devices || typeof devices.getDisplayMedia !== "function") {
    throw new Error(SCREEN_SHARE_UNAVAILABLE);
  }
  return devices.getDisplayMedia({ video: true, audio: false });
}