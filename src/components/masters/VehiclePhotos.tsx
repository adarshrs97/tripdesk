import React, { useEffect, useRef, useState } from 'react';
import { Camera, Download, Share2, Trash2 } from 'lucide-react';
import { MastersService, VehiclePhoto } from '../../services/mastersService';

/** Vehicle photos for sales: upload (compressed), view, download, share on phone, remove. */
interface Props {
  vehicleId: string;
  regNo: string;
}

const MAX_SIDE = 1600;

/** Shrink a picture to at most 1600 px on its longest side, as a JPEG data URL. */
export function compressImage(file: File, maxSide = MAX_SIDE, quality = 0.8): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`${file.name} is not a picture this browser can open.`));
    };
    img.src = url;
  });
}

function dataUrlToFile(dataUrl: string, name: string): File {
  const [head, b64] = dataUrl.split(',');
  const mime = /data:([^;]+)/.exec(head)?.[1] || 'image/jpeg';
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new File([bytes], name, { type: mime });
}

export const VehiclePhotos: React.FC<Props> = ({ vehicleId, regNo }) => {
  const [photos, setPhotos] = useState<VehiclePhoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<VehiclePhoto | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let live = true;
    MastersService.getVehiclePhotos(vehicleId)
      .then((p) => live && setPhotos(p))
      .catch((e) => live && setError(e.message))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [vehicleId]);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    setError(null);
    try {
      for (const file of Array.from(files)) {
        const img = await compressImage(file);
        const saved = await MastersService.addVehiclePhoto(vehicleId, img);
        setPhotos((p) => [...p, saved]);
      }
    } catch (e: any) {
      setError(e.message || 'Could not add the photo.');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const fileName = (i: number) => `${regNo.replace(/[^A-Z0-9]/gi, '')}_${i + 1}.jpg`;

  const download = (p: VehiclePhoto, i: number) => {
    const a = document.createElement('a');
    a.href = p.image;
    a.download = fileName(i);
    a.click();
  };

  const canShareFiles = typeof navigator !== 'undefined' && 'canShare' in navigator;
  const shareAll = async () => {
    const files = photos.map((p, i) => dataUrlToFile(p.image, fileName(i)));
    try {
      if (navigator.canShare?.({ files })) await navigator.share({ files, title: regNo });
      else photos.forEach(download);
    } catch {
      /* closed the share sheet */
    }
  };

  const remove = async (p: VehiclePhoto) => {
    if (!window.confirm('Remove this photo?')) return;
    try {
      await MastersService.deleteVehiclePhoto(p.id);
      setPhotos((x) => x.filter((y) => y.id !== p.id));
      setOpen(null);
    } catch (e: any) {
      setError(e.message);
    }
  };

  return (
    <fieldset className="border border-line rounded-xl p-4 space-y-3">
      <legend className="px-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-soft">Photos (for sales)</legend>
      {loading ? (
        <p className="text-ink-faint">Loading photos…</p>
      ) : (
        <div className="grid grid-cols-3 md:grid-cols-5 gap-2">
          {photos.map((p, i) => (
            <button key={p.id} type="button" onClick={() => setOpen(p)} className="aspect-[4/3] rounded-lg overflow-hidden border border-line bg-paper" aria-label={`Open photo ${i + 1}`}>
              <img src={p.image} alt={`${regNo} photo ${i + 1}`} className="w-full h-full object-cover" loading="lazy" />
            </button>
          ))}
          <button
            type="button"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
            className="aspect-[4/3] rounded-lg border-2 border-dashed border-line flex flex-col items-center justify-center gap-1 text-ink-soft hover:border-brand hover:text-brand disabled:opacity-50"
          >
            <Camera className="w-5 h-5" />
            <span className="text-[11px] font-semibold">{busy ? 'Adding…' : 'Add photos'}</span>
          </button>
        </div>
      )}
      <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => upload(e.target.files)} />
      {photos.length > 0 && (
        <div className="flex gap-3 text-[11px]">
          <button type="button" onClick={() => photos.forEach(download)} className="inline-flex items-center gap-1 text-brand font-semibold hover:underline">
            <Download className="w-3.5 h-3.5" /> Download all
          </button>
          {canShareFiles && (
            <button type="button" onClick={shareAll} className="inline-flex items-center gap-1 text-brand font-semibold hover:underline">
              <Share2 className="w-3.5 h-3.5" /> Share (WhatsApp etc.)
            </button>
          )}
        </div>
      )}
      {error && <p role="alert" className="text-red-700 bg-red-50 border border-red-200 rounded p-2">{error}</p>}

      {open && (
        <div className="fixed inset-0 z-[60] bg-black/80 flex flex-col items-center justify-center p-4" onClick={() => setOpen(null)}>
          <img src={open.image} alt={regNo} className="max-h-[80vh] max-w-full rounded-lg" onClick={(e) => e.stopPropagation()} />
          <div className="flex gap-3 mt-3" onClick={(e) => e.stopPropagation()}>
            <button type="button" onClick={() => download(open, photos.indexOf(open))} className="px-3 py-1.5 bg-white rounded-lg font-semibold inline-flex items-center gap-1">
              <Download className="w-4 h-4" /> Download
            </button>
            <button type="button" onClick={() => remove(open)} className="px-3 py-1.5 bg-white text-red-700 rounded-lg font-semibold inline-flex items-center gap-1">
              <Trash2 className="w-4 h-4" /> Remove
            </button>
            <button type="button" onClick={() => setOpen(null)} className="px-3 py-1.5 bg-white rounded-lg font-semibold">
              Close
            </button>
          </div>
        </div>
      )}
    </fieldset>
  );
};
