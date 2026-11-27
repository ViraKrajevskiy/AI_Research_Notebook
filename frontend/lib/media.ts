export async function localMedia(key: string, value?: File | null): Promise<Blob | undefined> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("arn.media", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("files");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction("files", value === undefined ? "readonly" : "readwrite");
      const store = transaction.objectStore("files");
      const request = value === undefined ? store.get(key) : value === null ? store.delete(key) : store.put(value, key);
      transaction.oncomplete = () => resolve(value === undefined ? request.result : undefined);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}
