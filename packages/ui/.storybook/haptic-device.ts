// Makes the page look like a phone to Haptic and useHaptics, for a unit test (jsdom) or a story's play (Chromium):
// "iphone" has Safari's switch input and a touch screen, "android" a vibrate whose calls are kept, "desktop" a mouse.
// Neither test browser plays a haptic, so this is how the iPhone and Android paths run anywhere but on a device.
// onVibrate hears each pattern Android would play. Returns the patterns and the undo.

export type HapticDevice = "iphone" | "android" | "desktop";

const userAgents: Record<HapticDevice, string> = {
  iphone:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 26_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.5 Mobile/15E148 Safari/604.1",
  android:
    "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36",
  desktop:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.5 Safari/605.1.15",
};

class Query extends EventTarget {
  constructor(
    public media: string,
    public matches: boolean,
  ) {
    super();
  }
}

export function pretendHapticDevice(
  device: HapticDevice,
  {
    reducedMotion = false,
    activated = true,
    onVibrate,
  }: { reducedMotion?: boolean; activated?: boolean; onVibrate?: (pattern: number | number[]) => void } = {},
) {
  const vibrations: (number | number[])[] = [];
  const matchMedia = window.matchMedia;
  window.matchMedia = ((media: string) => {
    if (media === "(prefers-reduced-motion: reduce)") return new Query(media, reducedMotion);
    if (media === "(pointer: coarse)") return new Query(media, device !== "desktop");
    return matchMedia.call(window, media);
  }) as typeof window.matchMedia;

  const own = (key: string, value: unknown) =>
    Object.defineProperty(navigator, key, { configurable: true, get: () => value });
  own("userAgent", userAgents[device]);
  own("maxTouchPoints", device === "desktop" ? 0 : 5);
  own("userActivation", { hasBeenActive: activated, isActive: activated });
  own(
    "vibrate",
    device === "android"
      ? (pattern: number | number[]) => {
          vibrations.push(pattern);
          onVibrate?.(pattern);
          return true;
        }
      : undefined,
  );

  const proto = HTMLInputElement.prototype;
  const hadSwitch = "switch" in proto;
  if (device === "iphone" && !hadSwitch)
    Object.defineProperty(proto, "switch", {
      configurable: true,
      get(this: HTMLInputElement) {
        return this.hasAttribute("switch");
      },
    });

  return {
    vibrations,
    undo() {
      window.matchMedia = matchMedia;
      for (const key of ["userAgent", "maxTouchPoints", "userActivation", "vibrate"])
        delete (navigator as unknown as Record<string, unknown>)[key];
      if (device === "iphone" && !hadSwitch) delete (proto as unknown as Record<string, unknown>).switch;
    },
  };
}
