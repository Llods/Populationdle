// The share card on the results screen: a preview plus a button to copy it.

/**
 * Wire up the card. Returns `show(text)`, called each time a game ends.
 * Phones and some browsers also get a "Share…" button for their share sheet.
 */
export function createShareCard() {
  const find = (id) => document.querySelector(`#${id}`);
  const preview = find('share-text');
  const copyButton = find('copy-button');
  const shareButton = find('share-button');
  const status = find('share-status');

  copyButton.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(preview.textContent);
      status.textContent = 'Copied.';
    } catch {
      // No clipboard access (blocked, or the page isn't on HTTPS or
      // localhost): select the text so it can be copied by hand.
      window.getSelection().selectAllChildren(preview);
      status.textContent = 'Couldn’t copy. The text is selected, so copy it by hand.';
    }
  });

  shareButton.hidden = !navigator.share;
  shareButton.addEventListener('click', async () => {
    try {
      await navigator.share({ text: preview.textContent });
    } catch (error) {
      // AbortError just means the player closed the share sheet.
      if (error.name !== 'AbortError') {
        status.textContent = 'Sharing didn’t work. Try Copy instead.';
      }
    }
  });

  return function show(text) {
    preview.textContent = text;
    status.textContent = '';
  };
}
