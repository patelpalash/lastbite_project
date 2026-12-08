import { useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { CircleAlert, X } from "lucide-react";
import { dietaryLabels } from "@lastbite/contracts";
import type { Dietary, Listing, ListingInput } from "@lastbite/contracts";
import { ApiError, api, messageFrom } from "./api";
import { useAuth } from "./auth";
import { localInputTime } from "./format";

interface Fields {
  name: string;
  description: string;
  provider: string;
  originalPriceCents: string;
  discountedPriceCents: string;
  quantity: string;
  dietary: Dietary[];
  pickupTime: string;
}

function Dialog({ title, children, busy, onClose }: { title: string; children: ReactNode; busy: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  return (
    <dialog ref={dialog} className="modal-card" aria-labelledby="modal-heading" onCancel={(event) => {
      event.preventDefault();
      if (!busy) onClose();
    }}>
      <div className="modal-heading"><h2 id="modal-heading">{title}</h2><button className="icon-button" disabled={busy} onClick={onClose} aria-label="Close dialog"><X size={21} /></button></div>
      {children}
    </dialog>
  );
}

export function ListingEditor({ listing, onClose, onSaved }: { listing: Listing | null; onClose: () => void; onSaved: () => void }) {
  const { user, role } = useAuth();
  const [fields, setFields] = useState<Fields>(() => ({
    name: listing?.name ?? "",
    description: listing?.description ?? "",
    provider: listing?.provider ?? (role === "provider" ? user?.displayName ?? "" : ""),
    originalPriceCents: listing ? (listing.originalPriceCents / 100).toFixed(2) : "",
    discountedPriceCents: listing ? (listing.discountedPriceCents / 100).toFixed(2) : "",
    quantity: listing ? String(listing.quantity) : "1",
    dietary: listing?.dietary ?? [],
    pickupTime: localInputTime(listing?.pickupTime ?? new Date(Date.now() + 2 * 3_600_000).toISOString()),
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  function update<K extends keyof Fields>(key: K, value: Fields[K]) {
    setFields((previous) => ({ ...previous, [key]: value }));
    if (fieldErrors[key]) setFieldErrors((previous) => ({ ...previous, [key]: "" }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setFieldErrors({});
    const pickup = new Date(fields.pickupTime);
    if (!Number.isFinite(pickup.getTime())) {
      setFieldErrors({ pickupTime: "Enter a valid pickup time." });
      return;
    }
    const input: Partial<ListingInput> = {
      ...fields,
      originalPriceCents: Math.round(Number(fields.originalPriceCents) * 100),
      discountedPriceCents: Math.round(Number(fields.discountedPriceCents) * 100),
      quantity: Number(fields.quantity),
      pickupTime: pickup.toISOString(),
    };
    if (listing && fields.pickupTime === localInputTime(listing.pickupTime)) delete input.pickupTime;

    setBusy(true);
    try {
      await api<Listing>(listing ? `/provider/listings/${listing.id}` : "/provider/listings", {
        method: listing ? "PATCH" : "POST",
        body: JSON.stringify(input),
      }, user);
      onSaved();
    } catch (failure) {
      setError(messageFrom(failure));
      if (failure instanceof ApiError && failure.fields) setFieldErrors(failure.fields);
    } finally {
      setBusy(false);
    }
  }

  function field(key: Exclude<keyof Fields, "description" | "dietary">, label: string, type = "text", options: { min?: number; max?: number; step?: number; maxLength?: number; minLength?: number } = {}) {
    return (
      <label>{label}
        <input required name={key} type={type} {...options} value={fields[key]} onChange={(event) => update(key, event.target.value)}
          aria-invalid={Boolean(fieldErrors[key])} aria-describedby={fieldErrors[key] ? `error-${key}` : undefined} />
        {fieldErrors[key] && <span className="field-error" id={`error-${key}`}>{fieldErrors[key]}</span>}
      </label>
    );
  }

  return (
    <Dialog title={listing ? "Edit food listing" : "New food listing"} busy={busy} onClose={onClose}>
      <form className="listing-form" onSubmit={submit}>
        <div className="form-grid">
          {field("name", "Food name", "text", { minLength: 2, maxLength: 100 })}
          {field("provider", "Provider name", "text", { minLength: 2, maxLength: 100 })}
        </div>
        <label>Description
          <textarea required name="description" rows={3} minLength={5} maxLength={500} value={fields.description} onChange={(event) => update("description", event.target.value)} />
          {fieldErrors.description && <span className="field-error">{fieldErrors.description}</span>}
        </label>
        <div className="form-grid">
          {field("originalPriceCents", "Original price (€)", "number", { min: 0, max: 10_000, step: 0.01 })}
          {field("discountedPriceCents", "LastBite price (€)", "number", { min: 0, max: 10_000, step: 0.01 })}
          {field("quantity", "Available quantity", "number", { min: 0, max: 1000, step: 1 })}
          {field("pickupTime", "Pickup time", "datetime-local")}
        </div>
        <fieldset>
          <legend>Dietary information</legend>
          <div className="dietary-choices">
            {(Object.keys(dietaryLabels) as Dietary[]).map((tag) => (
              <label key={tag}><input type="checkbox" checked={fields.dietary.includes(tag)} onChange={(event) => {
                update("dietary", event.target.checked ? [...fields.dietary, tag] : fields.dietary.filter((item) => item !== tag));
              }} />{dietaryLabels[tag]}</label>
            ))}
          </div>
        </fieldset>
        {error && <p className="form-error" role="alert"><CircleAlert size={18} />{error}</p>}
        <div className="modal-actions">
          <button type="button" className="button button-outline" disabled={busy} onClick={onClose}>Close</button>
          <button type="submit" className="button button-primary" disabled={busy}>{busy ? "Saving…" : listing ? "Save changes" : "Create listing"}</button>
        </div>
      </form>
    </Dialog>
  );
}

export function CancelListing({ listing, onClose, onSaved }: { listing: Listing; onClose: () => void; onSaved: () => void }) {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function cancel() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await api(`/provider/listings/${listing.id}`, { method: "DELETE" }, user);
      onSaved();
    } catch (failure) {
      setError(messageFrom(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title="Cancel this listing?" busy={busy} onClose={onClose}>
      <p className="cancel-description"><strong>{listing.name}</strong> will be removed from food browsing. It will remain in your listing history.</p>
      {error && <p className="form-error" role="alert"><CircleAlert size={18} />{error}</p>}
      <div className="modal-actions">
        <button type="button" className="button button-outline" disabled={busy} onClick={onClose}>Keep listing</button>
        <button type="button" className="button button-danger" disabled={busy} onClick={() => void cancel()}>{busy ? "Cancelling…" : "Cancel listing"}</button>
      </div>
    </Dialog>
  );
}
