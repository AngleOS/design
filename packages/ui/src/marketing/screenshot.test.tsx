import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Screenshot, screenSources } from "./screenshot.js";

const attrs = (el: Element | null | undefined) =>
  Object.fromEntries([...(el?.attributes ?? [])].map((a) => [a.name, a.value]));

describe("screenSources", () => {
  it("names one file a device by default, as apps/site captures them", () => {
    expect(screenSources("/screens/", "home")).toEqual({
      desktop: { src: "/screens/home.desktop.webp", avif: "/screens/home.desktop.avif", width: 1440, height: 900 },
      mobile: { src: "/screens/home.mobile.webp", avif: "/screens/home.mobile.avif", width: 390, height: 844 },
    });
  });

  it("names the desktop capture at each width, narrowest first, deduplicated, with the widest as its fallback", () => {
    const { desktop, mobile } = screenSources("/screens", "home", { widths: [1440, 640, 960, 960] });
    expect(desktop).toEqual({
      src: "/screens/home.desktop.1440.webp",
      avif: "/screens/home.desktop.1440.avif",
      width: 1440,
      height: 900,
      variants: [640, 960, 1440].map((w) => ({
        width: w,
        src: `/screens/home.desktop.${w}.webp`,
        avif: `/screens/home.desktop.${w}.avif`,
      })),
    });
    expect(mobile?.src).toBe("/screens/home.mobile.webp");
  });

  it("maps each name through the capture's manifest, and fails on a file it didn't write", () => {
    const manifest = Object.fromEntries(
      ["desktop.640.webp", "desktop.640.avif", "mobile.webp", "mobile.avif"].map((f) => [
        `home.${f}`,
        `home.${f.replace(/\.(\w+)$/, ".0123abcd.$1")}`,
      ]),
    );
    const { desktop, mobile } = screenSources("/s", "home", { widths: [640], manifest });
    expect(desktop.variants).toEqual([
      { width: 640, src: "/s/home.desktop.640.0123abcd.webp", avif: "/s/home.desktop.640.0123abcd.avif" },
    ]);
    expect(mobile?.avif).toBe("/s/home.mobile.0123abcd.avif");
    expect(() => screenSources("/s", "home", { widths: [640, 960], manifest })).toThrow(
      "home.desktop.960.webp is not in the manifest",
    );
  });
});

describe("Screenshot", () => {
  it("renders single files as before: no srcset widths, no sizes, lazy", () => {
    const { container } = render(<Screenshot {...screenSources("/screens", "home")} alt="Home" />);
    const [mobileAvif, mobileWebp, desktopAvif] = container.querySelectorAll("source");
    expect(attrs(mobileAvif)).toEqual({
      media: "(max-width: 639px)",
      type: "image/avif",
      srcset: "/screens/home.mobile.avif",
      width: "390",
      height: "844",
    });
    expect(attrs(mobileWebp)).toEqual({
      media: "(max-width: 639px)",
      srcset: "/screens/home.mobile.webp",
      width: "390",
      height: "844",
    });
    expect(attrs(desktopAvif)).toEqual({
      type: "image/avif",
      srcset: "/screens/home.desktop.avif",
      width: "1440",
      height: "900",
    });
    const img = container.querySelector("img");
    expect(attrs(img)).toMatchObject({
      src: "/screens/home.desktop.webp",
      width: "1440",
      height: "900",
      loading: "lazy",
    });
    expect(img).not.toHaveAttribute("srcset");
    expect(img).not.toHaveAttribute("sizes");
    expect(img).not.toHaveAttribute("fetchpriority");
  });

  it("lists the widths with w descriptors and a sizes that follows the layout", () => {
    const { container } = render(
      <Screenshot {...screenSources("/screens", "home", { widths: [640, 960, 1440] })} alt="Home" />,
    );
    const desktopAvif = container.querySelector("source:not([media])");
    expect(desktopAvif).toHaveAttribute(
      "srcset",
      "/screens/home.desktop.640.avif 640w, /screens/home.desktop.960.avif 960w, /screens/home.desktop.1440.avif 1440w",
    );
    expect(desktopAvif).toHaveAttribute("sizes", "(max-width: 639px) 15rem, 100vw");
    expect(desktopAvif).toHaveAttribute("width", "1440");
    expect(desktopAvif).toHaveAttribute("height", "900");
    const img = container.querySelector("img");
    expect(img).toHaveAttribute(
      "srcset",
      "/screens/home.desktop.640.webp 640w, /screens/home.desktop.960.webp 960w, /screens/home.desktop.1440.webp 1440w",
    );
    expect(img).toHaveAttribute("sizes", "(max-width: 639px) 15rem, 100vw");
    expect(img).toHaveAttribute("src", "/screens/home.desktop.1440.webp");
    // The phone's one file needs no sizes.
    for (const s of container.querySelectorAll("source[media]")) expect(s).not.toHaveAttribute("sizes");
  });

  it("takes the page's sizes, and the full viewport without a phone capture", () => {
    const { desktop } = screenSources("/screens", "home", { widths: [640, 1440] });
    const { container, rerender } = render(<Screenshot desktop={desktop} alt="Home" />);
    expect(container.querySelector("img")).toHaveAttribute("sizes", "100vw");
    rerender(<Screenshot desktop={desktop} alt="Home" sizes="(min-width: 1024px) 50vw, 100vw" />);
    expect(container.querySelector("source")).toHaveAttribute("sizes", "(min-width: 1024px) 50vw, 100vw");
    expect(container.querySelector("img")).toHaveAttribute("sizes", "(min-width: 1024px) 50vw, 100vw");
  });

  it("lists a phone capture's widths too", () => {
    const mobile = {
      src: "/m.780.webp",
      width: 390,
      height: 844,
      variants: [
        { width: 390, src: "/m.390.webp" },
        { width: 780, src: "/m.780.webp" },
      ],
    };
    const { container } = render(<Screenshot desktop={{ src: "/d.webp" }} mobile={mobile} alt="Home" />);
    const [phone] = container.querySelectorAll("source[media]");
    expect(attrs(phone)).toMatchObject({ srcset: "/m.390.webp 390w, /m.780.webp 780w", sizes: "(max-width: 639px) 15rem, 100vw" });
    expect(container.querySelectorAll("source[type]")).toHaveLength(0);
  });

  it("preserves website's density-list avif source without adding sizes", () => {
    const { mobile } = screenSources("/work", "filmkit");
    const avif = "/work/filmkit.desktop.224.avif 1x, /work/filmkit.desktop.448.avif 2x, /work/filmkit.desktop.672.avif 3x";
    const { container } = render(
      <Screenshot
        desktop={{ src: "/work/filmkit.desktop.448.webp", avif, width: 448, height: 280 }}
        mobile={mobile}
        alt="FilmKit"
      />,
    );
    const desktopAvif = container.querySelector("source:not([media])");
    expect(attrs(desktopAvif)).toEqual({ type: "image/avif", srcset: avif, width: "448", height: "280" });
    const img = container.querySelector("img");
    expect(img).toHaveAttribute("src", "/work/filmkit.desktop.448.webp");
    expect(img).not.toHaveAttribute("srcset");
    expect(img).not.toHaveAttribute("sizes");
  });

  it("fetches the priority shot first: eager with fetchpriority high", () => {
    const { container } = render(<Screenshot {...screenSources("/screens", "home")} alt="Home" priority />);
    const img = container.querySelector("img");
    expect(img).toHaveAttribute("loading", "eager");
    expect(img).toHaveAttribute("fetchpriority", "high");
  });
});
