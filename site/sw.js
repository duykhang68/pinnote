// Gỡ service worker cũ của PinNote từng đăng ký ở gốc shday.app.
// Removes the old PinNote service worker that was registered at the root.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
      .then(() => self.registration.unregister())
  );
});
