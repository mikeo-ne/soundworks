// Buyer files: Cloudflare R2 when it's switched on (no 50 MB cap), Supabase Storage otherwise.
import { callFn, supabase } from './supabase';

let statusP = null;
/** { enabled, max } — whether big-file storage is on, and the largest file it takes. */
export const fileStore = () => (statusP ||= callFn('r2-files', { action: 'status' }).catch(() => ({ enabled: false, max: 50 * 1048576 })));

/** Upload one buyer file. Returns the record kept in products.files. */
export async function putDeliverable(path, file, onProgress = () => {}) {
  const st = await fileStore();
  if (st.enabled) {
    const { url } = await callFn('r2-files', { action: 'upload', path });
    await new Promise((res, rej) => {
      const x = new XMLHttpRequest();
      x.open('PUT', url);
      if (file.type) x.setRequestHeader('Content-Type', file.type);
      x.upload.onprogress = e => e.lengthComputable && onProgress(e.loaded / e.total);
      x.onload = () => (x.status >= 200 && x.status < 300 ? res() : rej(new Error(file.name + ': upload failed (' + x.status + ')')));
      x.onerror = () => rej(new Error(file.name + ': upload failed. Check your connection and try again.'));
      x.send(file);
    });
    return { path, name: file.name, size: file.size, store: 'r2' };
  }
  const { error } = await supabase.storage.from('deliverables').upload(path, file, { upsert: true, contentType: file.type || undefined, cacheControl: '3600' });
  if (error) throw new Error(file.name + ': ' + error.message);
  return { path, name: file.name, size: file.size };
}

/** A short-lived download link for a buyer file. */
export async function deliverableUrl(f) {
  if (f.store === 'r2') return (await callFn('r2-files', { action: 'download', path: f.path, name: f.name })).url;
  const { data, error } = await supabase.storage.from('deliverables').createSignedUrl(f.path, 600, { download: f.name });
  if (error || !data?.signedUrl) throw error || new Error('Download not ready');
  return data.signedUrl;
}

/** The file itself (used to re-tag a preview from the buyer MP3). */
export async function deliverableBlob(f) {
  if (f.store === 'r2') { const r = await fetch(await deliverableUrl(f)); if (!r.ok) throw new Error('Could not load ' + f.name); return await r.blob(); }
  const { data, error } = await supabase.storage.from('deliverables').download(f.path);
  if (error) throw error; return data;
}

/** Delete buyer files, wherever they are. */
export async function removeDeliverables(list) {
  const r2 = list.filter(f => f.store === 'r2').map(f => f.path), sb = list.filter(f => f.store !== 'r2').map(f => f.path);
  if (sb.length) await supabase.storage.from('deliverables').remove(sb);
  if (r2.length) await callFn('r2-files', { action: 'delete', paths: r2 }).catch(() => {});
}
