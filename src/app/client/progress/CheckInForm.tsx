"use client";
import { useRef, useState, useTransition } from "react";
import { ImagePlus, Scale, Send, X } from "lucide-react";
import { useToast } from "@/components/Toast";
import { submitCheckInAction } from "./actions";
import s from "@/app/member/_shared/app.module.css";

const MAX_PHOTOS = 2;
const MAX_SIDE = 480;

/** Shrink an image to fit MAX_SIDE and return it as a JPEG data URL. */
function downscale(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) { URL.revokeObjectURL(url); reject(new Error("no canvas")); return; }
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.8));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("bad image")); };
    img.src = url;
  });
}

export default function CheckInForm({ coach, placeholder, already }: { coach: string; placeholder: string; already: boolean }) {
  const [weight, setWeight] = useState("");
  const [note, setNote] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [err, setErr] = useState<{ field?: string; msg: string } | null>(null);
  const [pending, start] = useTransition();
  const toast = useToast();
  const weightRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function onFiles(list: FileList | null) {
    if (!list) return;
    const files = Array.from(list).filter((f) => f.type.startsWith("image/"));
    const room = MAX_PHOTOS - photos.length;
    if (files.length > room) setErr({ field: "photos", msg: `You can add up to ${MAX_PHOTOS} photos.` });
    else setErr(null);
    try {
      const out = await Promise.all(files.slice(0, Math.max(0, room)).map(downscale));
      setPhotos((p) => [...p, ...out].slice(0, MAX_PHOTOS));
    } catch {
      setErr({ field: "photos", msg: "We couldn't read that photo. Try a JPG or PNG." });
    }
    if (fileRef.current) fileRef.current.value = "";
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const w = Number(weight);
    if (!weight.trim() || !Number.isFinite(w) || w < 30 || w > 250) {
      setErr({ field: "weight", msg: "Enter your weight in lb (66–550), for example 153.2." });
      weightRef.current?.focus();
      return;
    }
    setErr(null);
    start(async () => {
      const res = await submitCheckInAction({ weight, note, photos });
      if (!res.ok) {
        setErr({ field: res.field, msg: res.error });
        if (res.field === "weight") weightRef.current?.focus();
        return;
      }
      toast(res.message);
      setWeight("");
      setNote("");
      setPhotos([]);
    });
  }

  const wErr = err?.field === "weight";
  return (
    <form className={s.form} onSubmit={submit} noValidate>
      <div>
        <label className={s.fieldLabel} htmlFor="ciWeight">Weight this morning</label>
        <div className={s.inwrap}>
          <Scale size={18} />
          <input ref={weightRef} id="ciWeight" name="weight" type="number" inputMode="decimal" step="0.1" min={30} max={250}
            placeholder={placeholder} value={weight} onChange={(e) => setWeight(e.target.value)}
            aria-invalid={wErr || undefined} aria-describedby="ciWHint" />
          <span>lb</span>
        </div>
        <p id="ciWHint" className={`${s.fHint} ${wErr ? s.fErr : ""}`} role={wErr ? "alert" : undefined}>
          {wErr ? err!.msg : "Weigh in before breakfast for the fairest number."}
        </p>
      </div>

      <div>
        <label className={s.fieldLabel} htmlFor="ciNote">Note for {coach} <span className={s.small} style={{ fontWeight: 400 }}>(optional)</span></label>
        <textarea id="ciNote" className={s.textarea} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500}
          placeholder="How did this week feel?" />
      </div>

      <div>
        <span className={s.fieldLabel} id="ciPhotoLbl">Progress photos <span className={s.small} style={{ fontWeight: 400 }}>(up to {MAX_PHOTOS})</span></span>
        {photos.length < MAX_PHOTOS && (
          <label className={`${s.drop} ${photos.length ? s.dropHas : ""}`}>
            <input ref={fileRef} type="file" accept="image/*" multiple aria-labelledby="ciPhotoLbl" onChange={(e) => onFiles(e.target.files)} />
            <span className={s.ic}><ImagePlus size={20} /></span>
            <b>{photos.length ? "Add another photo" : "Add a progress photo"}</b>
            <span>Tap to choose · JPG or PNG</span>
          </label>
        )}
        {photos.length > 0 && (
          <div className={s.photos} style={{ marginTop: 8 }}>
            {photos.map((p, i) => (
              <figure key={i}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p} alt={`Progress photo ${i + 1}`} />
                <button type="button" className={s.iconbtn} onClick={() => setPhotos((cur) => cur.filter((_, k) => k !== i))}
                  aria-label={`Remove photo ${i + 1}`} style={{ position: "absolute", top: -8, right: -8, width: 26, height: 26, borderRadius: 999 }}>
                  <X size={14} />
                </button>
              </figure>
            ))}
          </div>
        )}
        {err?.field === "photos" && <p className={`${s.fHint} ${s.fErr}`} role="alert">{err.msg}</p>}
      </div>

      {err && !err.field && <p className="error" role="alert">{err.msg}</p>}
      {err?.field === "note" && <p className="error" role="alert">{err.msg}</p>}

      <button className="btn btn-p btn-block" type="submit" disabled={pending}>
        <Send size={16} />{pending ? "Sending…" : already ? `Update this week's check-in` : `Send to ${coach}`}
      </button>
    </form>
  );
}
