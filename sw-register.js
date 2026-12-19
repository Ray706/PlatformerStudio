// Registers the service worker once the page has loaded. Kept in its own file
// so the page needs no inline script and the Content-Security-Policy can
// refuse inline scripts.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
      .catch((err) => console.log('SW error:', err));
  });
}
