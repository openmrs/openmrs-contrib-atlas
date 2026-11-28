import { useEffect, useState } from "react";
import { config } from "../config.ts";
import { track } from "../lib/analytics.ts";

/** What the service writes after drawing the world images (specs/map-export). */
interface Manifest {
  drawn_at: string;
}

const SIZES = [
  { size: "1080p", label: "1080p" },
  { size: "4k", label: "4K" },
] as const;
const THEMES = [
  { theme: "light", label: "Light" },
  { theme: "dark", label: "Dark" },
] as const;

export const worldImageUrl = (size: string, theme: string) =>
  `${config.dataBaseUrl}/world/openmrs-atlas-world-${size}-${theme}.png`;

const drawnFormat = new Intl.DateTimeFormat("en", { dateStyle: "long", timeStyle: "short" });

/**
 * The four world images, redrawn nightly at stable addresses, for slides and pages that link to
 * them (specs/map-export, "World images in the Download panel").
 */
export function WorldImages() {
  const [state, setState] = useState<{ drawnAt?: Date; ready: boolean }>({ ready: false });

  useEffect(() => {
    let current = true;
    fetch(`${config.dataBaseUrl}/world/manifest.json`)
      .then((res) => (res.ok ? (res.json() as Promise<Manifest>) : undefined))
      .then((manifest) => {
        if (!current) return;
        const drawnAt = manifest ? new Date(manifest.drawn_at) : undefined;
        setState({
          ready: true,
          drawnAt: drawnAt && !Number.isNaN(drawnAt.getTime()) ? drawnAt : undefined,
        });
      })
      .catch(() => current && setState({ ready: true }));
    return () => {
      current = false;
    };
  }, []);

  return (
    <fieldset>
      <legend>World images</legend>
      {!state.ready ? null : state.drawnAt ? (
        <>
          <p className="hint">
            The whole world, redrawn every night at the same addresses, ready for slides. Last drawn{" "}
            {drawnFormat.format(state.drawnAt)}.
          </p>
          <ul className="world-images">
            {THEMES.map(({ theme, label }) => (
              <li key={theme}>
                <span>{label}</span>
                {SIZES.map(({ size, label: sizeLabel }) => (
                  <a
                    key={size}
                    href={worldImageUrl(size, theme)}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`${label} world image, ${sizeLabel}`}
                    onClick={() => track("download", { format: "world", size, theme })}
                  >
                    {sizeLabel}
                  </a>
                ))}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="hint">The world images aren't ready yet. They're drawn every night.</p>
      )}
    </fieldset>
  );
}
