import {newSave, validSave, type Save} from './run.ts';

let db: Promise<IDBDatabase> | undefined;
function connect() {
  return db ??= new Promise((resolve,reject) => {
    const req = indexedDB.open('beyond-the-mist', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('progress');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
export async function loadSave() {
  const database = await connect();
  return new Promise<Save>((resolve,reject) => {
    const store = database.transaction('progress').objectStore('progress');
    const current = store.get('current');
    const previous = store.get('previous');
    store.transaction.oncomplete = () => resolve(validSave(current.result) ? current.result : validSave(previous.result) ? previous.result : newSave());
    store.transaction.onerror = () => reject(store.transaction.error);
  });
}
let writes:Promise<void> = Promise.resolve();
export function writeSave(save:Save) {
  const snapshot = structuredClone(save);
  const write = writes.catch(()=>undefined).then(async () => {
    const database = await connect();
    return new Promise<void>((resolve,reject) => {
      const tx = database.transaction('progress','readwrite');
      const store = tx.objectStore('progress');
      const prior = store.get('current');
      prior.onsuccess = () => {
        if (validSave(prior.result)) store.put(prior.result,'previous');
        store.put(snapshot,'current');
      };
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
      tx.onerror = () => reject(tx.error);
    });
  });
  writes = write;
  return write;
}
export function exportSave(save:Save) {
  const file = new Blob([JSON.stringify(save,null,2)],{type:'application/json'});
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'beyond-the-mist-save.json';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),5000);
}
