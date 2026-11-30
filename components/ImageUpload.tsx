"use client";

/* ==========================================================================
   Admin photo picker.

   Drop a file (or click to browse) and it posts to /api/admin/uploads, then
   reports the stored URL back through `onChange`. The field it replaces took
   a hand-typed path, so a "paste a link" escape hatch stays available for
   images already hosted elsewhere.
   ========================================================================== */

import { useId, useRef, useState, type ChangeEvent, type ClipboardEvent, type DragEvent } from "react";
import { ApiError, apiUpload } from "@/lib/client";
import {
  ALLOWED_MIME,
  MAX_UPLOAD_BYTES,
  UPLOAD_ACCEPT,
  isUploadUrl,
  prettyBytes,
} from "@/lib/uploads";

interface UploadResponse {
  upload: { id: string; name: string; mime: string; bytes: number; url: string };
}

interface Props {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  /** Shown under the field when there's nothing to warn about. */
  hint?: string;
  /** Field-level message from the API, e.g. for `image`. */
  error?: string | null;
}

const TYPE_NAMES = ALLOWED_MIME.map((m) => m.slice("image/".length).toUpperCase()).join(", ");

export default function ImageUpload({ value, onChange, label = "Photo", hint, error }: Props) {
  const inputId = useId();
  const fileInput = useRef<HTMLInputElement>(null);

  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [linkMode, setLinkMode] = useState(false);

  async function upload(file: File) {
    setProblem(null);

    // Check here too, so an obvious mistake doesn't need a round trip.
    if (file.size > MAX_UPLOAD_BYTES) {
      setProblem(`That image is ${prettyBytes(file.size)}. The limit is ${prettyBytes(MAX_UPLOAD_BYTES)}.`);
      return;
    }
    if (file.type && !(ALLOWED_MIME as readonly string[]).includes(file.type)) {
      setProblem(`That file isn't a supported image. Use ${TYPE_NAMES}.`);
      return;
    }

    setBusy(true);
    try {
      const { upload: saved } = await apiUpload<UploadResponse>("/api/admin/uploads", file);
      onChange(saved.url);
    } catch (err) {
      setProblem(err instanceof ApiError ? err.message : "Couldn't upload that image.");
    } finally {
      setBusy(false);
    }
  }

  function onPick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    // Reset so picking the same file twice still fires a change.
    e.target.value = "";
    if (file) void upload(file);
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    if (busy) return;
    const file = e.dataTransfer.files?.[0];
    if (file) void upload(file);
  }

  /** Screenshots and copied images arrive on the clipboard, not as files. */
  function onPaste(e: ClipboardEvent<HTMLDivElement>) {
    if (busy) return;
    const file = Array.from(e.clipboardData.files)[0];
    if (file) {
      e.preventDefault();
      void upload(file);
    }
  }

  const message = problem ?? error ?? null;

  return (
    <div className={`adm-field adm-upload${message ? " adm-field--invalid" : ""}`}>
      <div className="adm-upload__head">
        <label htmlFor={inputId}>{label}</label>
        <button
          type="button"
          className="adm-upload__link"
          onClick={() => {
            setLinkMode((on) => !on);
            setProblem(null);
          }}
        >
          {linkMode ? "Upload a file" : "Paste a link"}
        </button>
      </div>

      {value ? (
        <div className="adm-upload__preview">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={value} alt="" />
          <div className="adm-upload__meta">
            <span className="adm-upload__name" title={value}>
              {isUploadUrl(value) ? "Uploaded photo" : value}
            </span>
            <div className="adm-upload__actions">
              <button
                type="button"
                className="adm-btn adm-btn--sm"
                onClick={() => fileInput.current?.click()}
                disabled={busy}
              >
                Replace
              </button>
              <button
                type="button"
                className="adm-btn adm-btn--sm adm-btn--danger"
                onClick={() => {
                  onChange("");
                  setProblem(null);
                }}
                disabled={busy}
              >
                Remove
              </button>
            </div>
          </div>
        </div>
      ) : (
        !linkMode && (
          <div
            className={`adm-upload__drop${dragging ? " is-dragging" : ""}${busy ? " is-busy" : ""}`}
            onClick={() => !busy && fileInput.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            onPaste={onPaste}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                fileInput.current?.click();
              }
            }}
          >
            {busy ? (
              <strong>Uploading…</strong>
            ) : (
              <>
                <strong>Click to choose a photo</strong>
                <span>or drag one here, or paste a screenshot</span>
                <span className="adm-upload__types">
                  {TYPE_NAMES} · up to {prettyBytes(MAX_UPLOAD_BYTES)}
                </span>
              </>
            )}
          </div>
        )
      )}

      {linkMode && (
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="/images/bl-101.jpg or https://…"
        />
      )}

      <input
        ref={fileInput}
        id={inputId}
        type="file"
        accept={UPLOAD_ACCEPT}
        onChange={onPick}
        hidden
      />

      {message ? (
        <span className="adm-field__error">{message}</span>
      ) : (
        hint && <span className="adm-field__hint">{hint}</span>
      )}
    </div>
  );
}
