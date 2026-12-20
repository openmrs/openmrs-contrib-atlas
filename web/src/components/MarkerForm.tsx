import type { Map as MapLibreMap } from "maplibre-gl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AtlasSnapshot, PublicMarker, Role } from "@openmrs-atlas/shared";
import { OTHER, OTHER_MAX_LENGTH } from "@openmrs-atlas/shared/lookups";
import {
  ApiError,
  api,
  markerPath,
  needsSignInAgain,
  type FieldError,
  type MarkerForm as FormData_,
  type MarkerResult,
} from "../lib/api.ts";
import { searchPlaces, type Place } from "../lib/places.ts";
import { FIRST_START_YEAR, MONTH_NAMES, joinStartDate, validStartYear } from "../lib/startDate.ts";
import { rememberPending, takePending } from "../auth/pending.ts";
import { AccountPicker } from "./AccountPicker.tsx";
import { endsDrag, useDraftPin } from "../map/draftPin.ts";
import { NotesField } from "../notes/NotesField.tsx";
import { SharingControls } from "./SharingControls.tsx";
import { useEscape } from "./useEscape.ts";

const LABELS: Record<string, string> = {
  name: "Name",
  organisation: "Organisation",
  latitude: "Latitude",
  longitude: "Longitude",
  type: "Type",
  distribution: "Distribution",
  openmrs_version: "OpenMRS version",
  site_count: "Number of sites",
  url: "Website",
  logo_url: "Logo",
  notes: "Notes",
  started_at: "Start date",
  contact_name: "Contact name",
  contact_email: "Contact email",
  owner: "Owner",
  status: "Status",
};

/** The service words reasons by column; people read them by the form's labels. */
function friendly(error: FieldError): string {
  if (error.field === "started_at") {
    return `Start date must be a year from ${FIRST_START_YEAR}, with a month if known, and can't be in the future.`;
  }
  const label = LABELS[error.field];
  return label ? error.reason.replace(new RegExp(`\\b${error.field}\\b`), label) : error.reason;
}

const STATUSES = ["active", "hidden", "closed", "deleted"];
const DRAFT_KEY = "atlas.draft";

type Values = Record<string, string>;
const EMPTY: Values = {
  name: "",
  organisation: "",
  latitude: "",
  longitude: "",
  type: "",
  distribution: "",
  openmrs_version: "",
  site_count: "",
  url: "",
  logo_url: "",
  notes: "",
  started_at: "",
  started_year: "",
  started_month: "",
  contact_name: "",
  contact_email: "",
  contact: "",
  owner: "",
  status: "",
};

interface Draft {
  key: string;
  values: Values;
  version?: string;
}

function takeDraft(key: string): Draft | undefined {
  try {
    const stored = sessionStorage.getItem(DRAFT_KEY);
    if (!stored) return undefined;
    const draft = JSON.parse(stored) as Draft;
    if (draft.key !== key) return undefined;
    sessionStorage.removeItem(DRAFT_KEY);
    return draft;
  } catch {
    return undefined;
  }
}

/** True if a draft for this form is waiting, without taking it. */
function hasDraft(key: string): boolean {
  try {
    const stored = sessionStorage.getItem(DRAFT_KEY);
    return Boolean(stored && (JSON.parse(stored) as Draft).key === key);
  } catch {
    return false;
  }
}

function saveDraft(draft: Draft) {
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Without storage, what was typed is lost on sign-in; nothing else depends on it.
  }
}

type Loaded = { form: FormData_ } | { error: string } | { expired: true };

async function loadForm(id: string): Promise<Loaded> {
  try {
    return { form: await api<FormData_>(markerPath(id)) };
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return { expired: true };
    return { error: err instanceof ApiError ? err.message : "This marker could not be loaded." };
  }
}

/** The fields the form sends, in order. */
const FIELDS = [
  "name",
  "organisation",
  "latitude",
  "longitude",
  "type",
  "distribution",
  "openmrs_version",
  "site_count",
  "url",
  "logo_url",
  "notes",
  "started_at",
] as const;

/** What the map already knows: shown, locked, while the rest of the form loads. */
function previewValues(marker: PublicMarker): Values {
  const values: Values = { ...EMPTY, status: marker.status };
  const known = marker as unknown as Record<string, unknown>;
  for (const field of FIELDS) values[field] = String(known[field] ?? "");
  return splitStartDate(values);
}

function toValues(form: FormData_): Values {
  const values: Values = { ...EMPTY, status: form.status };
  for (const [field, value] of Object.entries(form.fields)) values[field] = String(value ?? "");
  if (form.contact) Object.assign(values, form.contact);
  values.owner = form.owner ?? "";
  return splitStartDate(values);
}

/** The form edits a start date as a year box and a month menu (specs/marker-editing). */
function splitStartDate(values: Values): Values {
  const [year = "", month = ""] = (values.started_at ?? "").split("-");
  return { ...values, started_year: year, started_month: month };
}

interface Props {
  /** Undefined when adding a new marker. */
  markerId?: string;
  /** The marker as shown on the map, if it is: the form opens with it while the rest loads. */
  preview?: PublicMarker;
  snapshot: AtlasSnapshot;
  admin: boolean;
  map: MapLibreMap | null;
  /** The map's pin for a marker, so the edited site looks as it will once saved. */
  draftFeature: (marker: PublicMarker) => GeoJSON.Feature<GeoJSON.Point>;
  onSaved: (result: MarkerResult, id: string) => void;
  /** A change that keeps the form open, such as adding an editor. */
  onChanged: (result: MarkerResult, id: string) => void;
  onClose: () => void;
  /** `fresh`: a weighty action needs the password again (specs/user-sign-in). */
  onSignIn: (fresh?: boolean) => void;
  /** The session ended with this form open. */
  sessionEnded: boolean;
  /** The email on the signed-in person's OpenMRS ID, for "Use my email address". */
  myEmail?: string;
}

export function MarkerForm({
  markerId,
  preview,
  snapshot,
  admin,
  map,
  draftFeature,
  onSaved,
  onChanged,
  onClose,
  onSignIn,
  sessionEnded,
  myEmail,
}: Props) {
  const draftKey = markerId ?? "add";
  // A waiting draft is shown once loaded, never after the map's values (specs/marker-editing).
  const [opening] = useState(() =>
    markerId && preview && !hasDraft(markerId) ? previewValues(preview) : undefined,
  );
  const [values, setValues] = useState<Values>(() =>
    markerId ? (opening ?? EMPTY) : (takeDraft("add")?.values ?? EMPTY),
  );
  const [initial, setInitial] = useState<Values>(opening ?? EMPTY);
  const [form, setForm] = useState<FormData_>();
  const [loading, setLoading] = useState(Boolean(markerId));
  const [loadError, setLoadError] = useState<string>();
  const [errors, setErrors] = useState<FieldError[]>([]);
  const [message, setMessage] = useState<string>();
  const [conflict, setConflict] = useState(false);
  const [expired, setExpired] = useState(false);
  // A weighty change (an owner, status, or someone else's marker, by an admin) needs a recent
  // sign-in; the session itself is fine (specs/user-sign-in).
  const [freshNeeded, setFreshNeeded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [logoError, setLogoError] = useState<string>();

  const role: Role | undefined = form?.role;
  // Owners, editors and admins (specs/marker-ownership).
  const canContact = !markerId || role !== undefined;
  // A marker that didn't load has no form to fill in, so no location to set.
  const ready = !markerId || Boolean(form);
  // Showing the map's details while the rest loads.
  const previewing = Boolean(opening) && loading && !form;
  // Nothing can be changed while the form loads or saves.
  const locked = saving || previewing;

  // Set when coming back from signing in to save (specs/user-sign-in).
  const resumeSave = useRef(!markerId);

  const applyLoaded = useCallback(
    (loaded: Loaded) => {
      if ("error" in loaded) {
        setLoadError(loaded.error);
      } else if ("expired" in loaded) {
        setExpired(true);
      } else {
        const fresh = toValues(loaded.form);
        const draft = takeDraft(draftKey);
        setForm(draft?.version ? { ...loaded.form, version: draft.version } : loaded.form);
        setInitial(fresh);
        setValues(draft?.values ?? fresh);
        // Back from signing in to save: finish the save once this draft is in the form.
        if (draft && takePending("save", draftKey)) resumeSave.current = true;
      }
      setLoading(false);
    },
    [draftKey],
  );

  useEffect(() => {
    if (!markerId) return;
    let current = true;
    void loadForm(markerId).then((loaded) => {
      if (current) applyLoaded(loaded);
    });
    return () => {
      current = false;
    };
  }, [markerId, applyLoaded]);

  function reload() {
    if (!markerId) return;
    setLoading(true);
    setLoadError(undefined);
    setConflict(false);
    void loadForm(markerId).then(applyLoaded);
  }

  const dirty = useMemo(
    () => JSON.stringify(values) !== JSON.stringify(initial),
    [values, initial],
  );

  const set = (field: string, value: string) => setValues((v) => ({ ...v, [field]: value }));
  /** Distribution or version: true once "Other" is chosen, false once a list value is. */
  const [otherChosen, setOtherChosen] = useState<Record<string, boolean>>({});
  /** The field whose Other text input takes focus when it appears, after choosing "Other". */
  const focusOther = useRef<string>(undefined);

  const close = useCallback(() => {
    // A save in progress finishes before the form can close.
    if (saving) return;
    if (dirty) setDiscarding((showing) => !showing);
    else onClose();
  }, [dirty, onClose, saving]);
  useEscape(close);

  // The question floats at the top of the panel wherever it is scrolled; focus goes to it so
  // keyboard and screen reader users meet it too.
  const keepEditing = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (discarding) keepEditing.current?.focus();
  }, [discarding]);
  // The same for the request to sign in again before a weighty change (specs/user-sign-in).
  const freshSignIn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (freshNeeded) freshSignIn.current?.focus();
  }, [freshNeeded]);

  // The location: the site's pin, drawn as it will look once saved, placed by dragging it,
  // clicking the map or choosing a search result (specs/marker-editing).
  const latitude = Number(values.latitude);
  const longitude = Number(values.longitude);
  const located =
    values.latitude !== "" &&
    values.longitude !== "" &&
    Math.abs(latitude) <= 90 &&
    Math.abs(longitude) <= 180;
  const place = useCallback((lat: number, lng: number) => {
    setValues((v) => ({ ...v, latitude: lat.toFixed(5), longitude: lng.toFixed(5) }));
  }, []);

  useEffect(() => {
    if (!map || !ready || locked) return;
    const onClick = (e: { lngLat: { lat: number; lng: number } }) => {
      // Letting go of the pin isn't a click on the map below it.
      if (endsDrag(map)) return;
      place(e.lngLat.lat, e.lngLat.lng);
    };
    map.on("click", onClick);
    return () => {
      map.off("click", onClick);
    };
  }, [map, ready, locked, place]);

  // No pin without a form: a preview whose marker then fails to load has none.
  const showPin = located && (ready || previewing);
  const siteCount = Number(values.site_count);
  const draft = useMemo(
    () =>
      showPin
        ? draftFeature({
            id: markerId ?? "",
            name: values.name ?? "",
            latitude,
            longitude,
            type: values.type ?? "",
            distribution: values.distribution || undefined,
            openmrs_version: values.openmrs_version || undefined,
            site_count: Number.isInteger(siteCount) && siteCount > 0 ? siteCount : undefined,
            status: (values.status || "active") as PublicMarker["status"],
          })
        : undefined,
    [
      showPin,
      draftFeature,
      markerId,
      values.name,
      latitude,
      longitude,
      values.type,
      values.distribution,
      values.openmrs_version,
      siteCount,
      values.status,
    ],
  );
  useDraftPin(map, draft, { draggable: !locked && ready, onMove: place });

  // Place search
  const [placeQuery, setPlaceQuery] = useState("");
  const [places, setPlaces] = useState<Place[]>();
  const [placeError, setPlaceError] = useState<string>();

  async function findPlace() {
    setPlaceError(undefined);
    try {
      setPlaces(await searchPlaces(placeQuery));
    } catch {
      setPlaces(undefined);
      setPlaceError("Place search isn't available right now. You can click the map instead.");
    }
  }

  function choosePlace(found: Place) {
    place(found.latitude, found.longitude);
    setPlaces(undefined);
    map?.easeTo({ center: [found.longitude, found.latitude], zoom: Math.max(map.getZoom(), 8) });
  }

  async function uploadLogo(file: File) {
    setLogoError(undefined);
    const body = new FormData();
    body.set("logo", file);
    try {
      const { url } = await api<{ url: string }>("/logos", "POST", body);
      set("logo_url", url);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) setExpired(true);
      else setLogoError(err instanceof ApiError ? err.message : "The logo could not be uploaded.");
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    await submit();
  }

  /**
   * Saves the form. A first save that needs a fresh sign-in goes straight to sign in and is
   * finished on the way back; a resumed one asks instead (specs/user-sign-in).
   */
  async function submit(resumed = false) {
    setSaving(true);
    setErrors([]);
    setMessage(undefined);
    setConflict(false);
    const fields = Object.fromEntries(FIELDS.map((f) => [f, values[f] ?? ""]));
    fields.started_at = joinStartDate(values.started_year ?? "", values.started_month ?? "");
    const contact = canContact
      ? {
          contact_name: values.contact_name,
          contact_email: values.contact_email,
          contact: values.contact,
        }
      : undefined;
    const owner = (values.owner ?? "").trim();
    const ownerChanged = admin && owner !== initial.owner;
    const statusChanged = admin && Boolean(markerId) && values.status !== initial.status;
    const body = {
      fields,
      ...(contact ? { contact } : {}),
      ...(ownerChanged ? { owner } : {}),
      ...(statusChanged ? { status: values.status } : {}),
      ...(markerId ? { version: form?.version } : {}),
    };
    try {
      const result = markerId
        ? await api<MarkerResult>(markerPath(markerId), "PATCH", body)
        : await api<MarkerResult>("/markers", "POST", body);
      onSaved(result, markerId ?? result.id!);
    } catch (err) {
      if (needsSignInAgain(err) && !resumed) {
        rememberPending("save", draftKey, {});
        signInAgain(true);
        // Stay "Saving…" while the page goes to sign in.
        return;
      } else if (needsSignInAgain(err)) setFreshNeeded(true);
      else if (err instanceof ApiError && err.status === 401) setExpired(true);
      else if (err instanceof ApiError && err.status === 409) setConflict(true);
      else if (err instanceof ApiError) {
        setErrors(err.errors);
        if (err.errors.length === 0) setMessage(err.message);
      } else setMessage("The marker could not be saved. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  // Resume a save once the restored form has rendered (an added marker has nothing to load).
  useEffect(() => {
    if (!resumeSave.current || (markerId && !form)) return;
    resumeSave.current = false;
    if (!markerId && !takePending("save", draftKey)) return;
    void Promise.resolve().then(() => submit(true));
  });

  function signInAgain(fresh = false) {
    saveDraft({ key: draftKey, values, version: form?.version });
    onSignIn(fresh);
  }

  const errorFor = (field: string) => errors.filter((e) => e.field === field).map(friendly);

  function textField(
    field: string,
    options: { required?: boolean; type?: string; inRequiredGroup?: boolean; hint?: string } = {},
  ) {
    const fieldErrors = errorFor(field);
    const hintId = `hint-${field}`;
    return (
      <label>
        {LABELS[field]}
        {options.required && !options.inRequiredGroup && " (required)"}
        <input
          type={options.type ?? "text"}
          value={values[field]}
          required={options.required}
          aria-invalid={fieldErrors.length > 0}
          aria-describedby={options.hint ? hintId : undefined}
          onChange={(e) => set(field, e.target.value)}
        />
        {options.hint && (
          <span id={hintId} className="hint">
            {options.hint}
          </span>
        )}
        {fieldErrors.map((reason) => (
          <span key={reason} className="error">
            {reason}
          </span>
        ))}
      </label>
    );
  }

  function startDateField() {
    const fieldErrors = errorFor("started_at");
    const year = values.started_year ?? "";
    const yearOk = validStartYear(year.trim());
    const now = new Date();
    const thisYear = String(now.getFullYear()) === year.trim();
    return (
      <fieldset className="start-date">
        <legend>{LABELS.started_at}</legend>
        <p className="hint" id="hint-started_at">
          When this site began using OpenMRS, which may be before it was added to the Atlas. Leave
          blank if unknown.
        </p>
        <div className="coordinates">
          <label>
            Year
            <input
              type="text"
              inputMode="numeric"
              maxLength={4}
              placeholder="YYYY"
              value={year}
              aria-invalid={fieldErrors.length > 0}
              aria-describedby="hint-started_at"
              onChange={(e) => {
                const next = e.target.value;
                setValues((v) => ({
                  ...v,
                  started_year: next,
                  ...(next.trim() === "" ? { started_month: "" } : {}),
                }));
              }}
            />
          </label>
          <label>
            Month
            <select
              value={yearOk ? (values.started_month ?? "") : ""}
              disabled={!yearOk}
              onChange={(e) => set("started_month", e.target.value)}
            >
              <option value="">—</option>
              {MONTH_NAMES.map((name, i) => (
                <option
                  key={name}
                  value={String(i + 1).padStart(2, "0")}
                  disabled={thisYear && i > now.getMonth()}
                >
                  {name}
                </option>
              ))}
            </select>
          </label>
        </div>
        {fieldErrors.map((reason) => (
          <span key={reason} className="error">
            {reason}
          </span>
        ))}
      </fieldset>
    );
  }

  function selectField(field: string, options: string[], settings: { required?: boolean } = {}) {
    const current = values[field] ?? "";
    // A value the lists no longer hold stays visible, so it can be seen and corrected.
    const all = current && !options.includes(current) ? [current, ...options] : options;
    const fieldErrors = errorFor(field);
    return (
      <label>
        {LABELS[field]}
        {settings.required && " (required)"}
        <select
          value={current}
          required={settings.required}
          aria-invalid={fieldErrors.length > 0}
          onChange={(e) => set(field, e.target.value)}
        >
          <option value="">{settings.required ? "Choose…" : "Not set"}</option>
          {all.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
        {fieldErrors.map((reason) => (
          <span key={reason} className="error">
            {reason}
          </span>
        ))}
      </label>
    );
  }

  /**
   * A list plus "Other" with a free-text value (specs/marker-editing). The field's value is the
   * list entry, the text, or `Other` when the text is blank.
   */
  function choiceField(field: "distribution" | "openmrs_version", options: string[]) {
    const current = values[field] ?? "";
    const isOther = otherChosen[field] ?? (current !== "" && !options.includes(current));
    const text = isOther && current !== OTHER ? current : "";
    const fieldErrors = errorFor(field);
    const textId = `${field}-other`;
    return (
      <div className="choice-field">
        <label>
          {LABELS[field]}
          <select
            value={isOther ? OTHER : current}
            aria-invalid={fieldErrors.length > 0}
            onChange={(e) => {
              const chosen = e.target.value;
              if (chosen === OTHER) {
                setOtherChosen((o) => ({ ...o, [field]: true }));
                set(field, text || OTHER);
                focusOther.current = field;
              } else {
                setOtherChosen((o) => ({ ...o, [field]: false }));
                set(field, chosen);
              }
            }}
          >
            <option value="">Not set</option>
            {options.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
            <option value={OTHER}>Other…</option>
          </select>
        </label>
        {isOther && (
          <label htmlFor={textId} className="other-value">
            {field === "distribution" ? "Distribution name" : "Version"} (optional)
            <input
              id={textId}
              ref={(el) => {
                if (el && focusOther.current === field) {
                  focusOther.current = undefined;
                  el.focus();
                }
              }}
              type="text"
              value={text}
              maxLength={OTHER_MAX_LENGTH[field]}
              aria-invalid={fieldErrors.length > 0}
              onChange={(e) => set(field, e.target.value.trim() === "" ? OTHER : e.target.value)}
            />
          </label>
        )}
        {fieldErrors.map((reason) => (
          <span key={reason} className="error">
            {reason}
          </span>
        ))}
      </div>
    );
  }

  const title = markerId ? "Edit marker" : "Add a site";

  return (
    <aside className="panel marker-form" aria-label={title}>
      <div className="panel-header">
        <h2>{title}</h2>
        <button type="button" className="icon-button" aria-label="Close form" onClick={close}>
          ×
        </button>
      </div>

      {discarding && (
        <div role="alertdialog" aria-label="Discard your changes?" className="confirm floating">
          <p>Discard your changes?</p>
          <div className="button-row">
            <button type="button" className="primary" onClick={onClose}>
              Discard
            </button>
            <button
              ref={keepEditing}
              type="button"
              className="secondary"
              onClick={() => setDiscarding(false)}
            >
              Keep editing
            </button>
          </div>
        </div>
      )}

      {(expired || sessionEnded) && (
        <div role="alert" className="confirm">
          <p>
            {ready
              ? "Your session has ended. Sign in again to carry on; what you typed will be kept."
              : "Your session has ended. Sign in again to edit this marker."}
          </p>
          <button type="button" className="primary" onClick={() => signInAgain()}>
            Sign in again
          </button>
        </div>
      )}

      {freshNeeded && !expired && !sessionEnded && (
        <div role="alert" className="confirm floating">
          <p>
            For your safety, please sign in again to do this. What you typed will be kept, and you
            can save once you're back.
          </p>
          <button
            ref={freshSignIn}
            type="button"
            className="primary"
            onClick={() => signInAgain(true)}
          >
            Sign in again
          </button>
        </div>
      )}

      {conflict && (
        <div role="alert" className="confirm">
          <p>
            Someone else has changed this marker since you opened it, so your changes weren't saved.
            What you typed is still here.
          </p>
          <button type="button" className="secondary" onClick={reload}>
            Load the latest version (replaces what you typed)
          </button>
        </div>
      )}

      {loading && !previewing && <p role="status">Loading…</p>}
      {previewing && (
        <p role="status" className="hint">
          Loading the rest of this marker…
        </p>
      )}
      {loadError && (
        <p className="error" role="alert">
          {loadError}
        </p>
      )}

      {((!loading && ready) || previewing) && !loadError && (
        <>
          {form && form.problems.length > 0 && (
            <p className="error">Needs fixing: {form.problems.join("; ")}</p>
          )}
          <form onSubmit={(e) => void save(e)} noValidate={false} aria-busy={locked}>
            <fieldset className="form-body" disabled={locked}>
              {textField("name", { required: true })}
              {/* Next to the name, to be filled in (specs/marker-editing, "Organisation is encouraged"). */}
              {textField("organisation", {
                hint: "Lets your organisation filter the Atlas to its sites, and share or embed that map.",
              })}

              <fieldset>
                <legend>Location (required)</legend>
                <p className="hint">
                  Search for a place or click the map, then drag the pin to adjust it.
                </p>
                <div className="place-search">
                  <label>
                    Find a place
                    <input
                      type="search"
                      value={placeQuery}
                      onChange={(e) => setPlaceQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          if (placeQuery.trim()) void findPlace();
                        }
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    className="secondary"
                    disabled={!placeQuery.trim()}
                    onClick={() => void findPlace()}
                  >
                    Search
                  </button>
                </div>
                {placeError && <p className="error">{placeError}</p>}
                {places && (
                  <>
                    {places.length === 0 && <p className="hint">No places found.</p>}
                    <ul className="place-results">
                      {places.map((p) => (
                        <li key={`${p.latitude},${p.longitude},${p.name}`}>
                          <button type="button" className="link" onClick={() => choosePlace(p)}>
                            {p.name}
                          </button>
                        </li>
                      ))}
                    </ul>
                    <p className="hint">Place search by OpenStreetMap Nominatim.</p>
                  </>
                )}
                <div className="coordinates">
                  {textField("latitude", { required: true, inRequiredGroup: true })}
                  {textField("longitude", { required: true, inRequiredGroup: true })}
                </div>
              </fieldset>

              {selectField(
                "type",
                snapshot.types.map((t) => t.name),
                { required: true },
              )}
              {choiceField(
                "distribution",
                snapshot.distributions.map((d) => d.name),
              )}
              {choiceField(
                "openmrs_version",
                snapshot.versions.map((v) => v.version),
              )}
              {textField("site_count", { type: "number" })}
              {textField("url", { type: "url" })}

              <label>
                Logo (PNG, JPEG or WebP, up to 2 MB)
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void uploadLogo(file);
                  }}
                />
              </label>
              {values.logo_url && (
                <div className="logo-preview">
                  <img className="logo" src={values.logo_url} alt="Logo preview" />
                  <button type="button" className="link" onClick={() => set("logo_url", "")}>
                    Remove logo
                  </button>
                </div>
              )}
              {logoError && (
                <p className="error" role="alert">
                  {logoError}
                </p>
              )}

              <NotesField
                label={LABELS.notes!}
                value={values.notes ?? ""}
                onChange={(notes) => set("notes", notes)}
                errors={errorFor("notes")}
              />

              {startDateField()}

              {canContact && (
                <fieldset>
                  <legend>Contact</legend>
                  <p className="hint">Contact details are private and are never published.</p>
                  {textField("contact_name")}
                  {textField("contact_email", { type: "email" })}
                  {myEmail && values.contact_email !== myEmail && (
                    <button
                      type="button"
                      className="link use-my-email"
                      onClick={() => set("contact_email", myEmail)}
                    >
                      Use my email address
                    </button>
                  )}
                  <label className="checkbox">
                    <input
                      type="checkbox"
                      checked={values.contact === "yes"}
                      onChange={(e) => set("contact", e.target.checked ? "yes" : "")}
                    />
                    Accept messages through the Atlas
                  </label>
                  <p className="hint">
                    People can write to this site from its details on the map. Messages go to the
                    contact email, which is never shown to them; you see their address only when
                    they write.
                  </p>
                </fieldset>
              )}

              {admin && !previewing && (
                <fieldset>
                  <legend>Admin</legend>
                  <AccountPicker
                    label={LABELS.owner!}
                    value={values.owner ?? ""}
                    onChange={(username) => set("owner", username)}
                  />
                  {errorFor("owner").map((reason) => (
                    <span key={reason} className="error">
                      {reason}
                    </span>
                  ))}
                  {markerId && selectField("status", STATUSES, { required: true })}
                </fieldset>
              )}
            </fieldset>

            {errors
              .filter((e) => !(e.field in EMPTY))
              .map((e) => (
                <p key={e.reason} className="error" role="alert">
                  {friendly(e)}
                </p>
              ))}
            {errors.length > 0 && (
              <p className="error" role="alert">
                Please check the highlighted fields.
              </p>
            )}
            {message && (
              <p className="error" role="alert">
                {message}
              </p>
            )}
            <div className="button-row">
              <button type="submit" className="primary" disabled={locked}>
                {saving ? "Saving…" : "Save"}
              </button>
              <button type="button" className="secondary" disabled={saving} onClick={close}>
                Cancel
              </button>
            </div>
            {saving && (
              <p role="status" className="hint">
                Saving your changes and updating the map…
              </p>
            )}
          </form>

          {markerId && form?.editors && (
            <SharingControls
              markerId={markerId}
              editors={form.editors}
              offerTo={form.offer_to}
              hasOwner={Boolean(form.owner)}
              onResult={(result) => {
                setForm((f) => (f ? { ...f, version: result.version } : f));
                onChanged(result, markerId);
              }}
              onEditors={(editors) => setForm((f) => (f ? { ...f, editors } : f))}
              onOffer={(to) => setForm((f) => (f ? { ...f, offer_to: to } : f))}
              onSignInAgain={() => signInAgain(true)}
            />
          )}
        </>
      )}
    </aside>
  );
}
