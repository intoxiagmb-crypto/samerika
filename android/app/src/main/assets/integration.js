(() => {
  if (window.__samerikaAndroid) return;
  window.__samerikaAndroid = true;
  window.SamerikaNative = {
    previewDocument: options => window.prompt('samerika:preview', JSON.stringify(options)) === 'accepted',
    sharePdf: options => new Promise((resolve, reject) => {
      const id = crypto.randomUUID();
      let timer;
      const finish = event => {
        if (event.detail?.id !== id) return;
        clearTimeout(timer);
        window.removeEventListener('samerika:pdf-share-result', finish);
        if (event.detail.error) reject(new Error(event.detail.error)); else resolve();
      };
      window.addEventListener('samerika:pdf-share-result', finish);
      timer = setTimeout(() => finish({detail:{id,error:'PDF sharing timed out. Please try again.'}}), 120000);
      const accepted = window.prompt('samerika:share-pdf', JSON.stringify({...options,id}));
      if (accepted !== 'accepted') finish({detail:{id,error:'Unable to start PDF sharing.'}});
    })
  };
  // Older hosted bundles already open this dialog. Hand it to the native viewer
  // too, so installing the APK fixes Preview before the next website deployment.
  const previewExistingDialog = () => {
    const dialog = document.querySelector('dialog.document-preview-dialog[open]');
    if (!dialog || dialog.dataset.nativePreviewHandled) return;
    const link = dialog.querySelector('.document-preview-header a[download]');
    const close = dialog.querySelector('.document-preview-header button');
    if (!link || !close) return;
    const url = new URL(link.href, location.href);
    if (url.origin !== location.origin || url.pathname !== '/api/files') return;
    dialog.dataset.nativePreviewHandled = 'true';
    if (window.SamerikaNative.previewDocument({
      id: url.searchParams.get('id'),
      name: dialog.querySelector('h2')?.textContent || 'Document',
      language: document.querySelector('[data-crm-language]')?.getAttribute('data-crm-language') || 'en'
    })) close.click();
  };
  new MutationObserver(previewExistingDialog).observe(document.documentElement, {childList:true,subtree:true,attributes:true,attributeFilter:['open']});
  previewExistingDialog();
  window.print = () => window.prompt('samerika:print', '');
  const exportAnchor = anchor => {
    if (!anchor || !anchor.hasAttribute('download') || !anchor.href.startsWith('blob:')) return false;
    // Start reading before the website revokes its temporary object URL.
    fetch(anchor.href).then(response => response.blob()).then(blob => {
      if (blob.size > 8 * 1024 * 1024) throw new Error('Export exceeds the 8 MB app limit. Use the website to export this report.');
      const reader = new FileReader();
      reader.onload = () => window.prompt('samerika:save', JSON.stringify({
        name: anchor.download || 'samerika-export.csv',
        mime: blob.type || 'text/csv',
        data: reader.result.split(',')[1]
      }));
      reader.readAsDataURL(blob);
    }).catch(error => window.alert(error.message || 'Export failed. Please try again.'));
    return true;
  };
  // The portal invokes click() on a detached anchor, which never bubbles to document.
  const originalClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (!exportAnchor(this)) originalClick.call(this);
  };
  document.addEventListener('click', event => {
    const anchor = event.target.closest?.('a[download]');
    if (exportAnchor(anchor)) event.preventDefault();
  }, true);
})();
