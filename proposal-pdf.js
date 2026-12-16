/* Download a proposal PDF with explicit URI annotations on the displayed URLs. */
(() => {
  const button = document.querySelector('.proposal-pdf');
  const doc = document.getElementById('doc');
  if (!button || !doc) return;
  const load = (src, ready) => ready() ? Promise.resolve() : new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.onload = () => ready() ? resolve() : reject(new Error('Library unavailable'));
    script.onerror = reject;
    document.head.appendChild(script);
  });
  button.addEventListener('click', async () => {
    const label = button.textContent;
    button.disabled = true;
    button.textContent = 'Preparing PDF…';
    try {
      await load('./html2canvas.min.js', () => !!window.html2canvas);
      await load('./pdf-lib.min.js', () => !!window.PDFLib);
      if (document.fonts) await document.fonts.ready;
      const bounds = doc.getBoundingClientRect();
      const urls = Array.from(doc.querySelectorAll('.sample a[href], .cta a[href]')).flatMap(a => {
        let url;
        try { url = new URL(a.href); } catch { return []; }
        if (!['http:', 'https:'].includes(url.protocol)) return [];
        return Array.from(a.getClientRects()).map(r => ({
          url: url.href, x: r.left - bounds.left, y: r.top - bounds.top,
          w: r.width, h: r.height
        }));
      });
      const canvas = await window.html2canvas(doc, { scale: 2, useCORS: true, backgroundColor: '#ffffff' });
      const { PDFDocument, PDFString } = window.PDFLib;
      const pdf = await PDFDocument.create();
      const width = 595.28, height = 841.89, margin = 36;
      const factor = (width - 2 * margin) / canvas.width;
      const sliceHeight = Math.floor((height - 2 * margin) / factor);
      const scaleX = canvas.width / bounds.width;
      const scaleY = canvas.height / bounds.height;
      for (let top = 0; top < canvas.height; top += sliceHeight) {
        const h = Math.min(sliceHeight, canvas.height - top);
        const part = document.createElement('canvas');
        part.width = canvas.width; part.height = h;
        part.getContext('2d').drawImage(canvas, 0, top, canvas.width, h, 0, 0, canvas.width, h);
        const image = await pdf.embedPng(part.toDataURL('image/png'));
        const page = pdf.addPage([width, height]);
        page.drawImage(image, { x: margin, y: height - margin - h * factor,
          width: canvas.width * factor, height: h * factor });
        const annotations = [];
        for (const link of urls) {
          const left = link.x * scaleX, right = (link.x + link.w) * scaleX;
          const y1 = Math.max(top, link.y * scaleY);
          const y2 = Math.min(top + h, (link.y + link.h) * scaleY);
          if (y2 <= y1 || right <= left) continue;
          const annotation = pdf.context.obj({
            Type: 'Annot', Subtype: 'Link',
            Rect: [margin + left * factor, height - margin - (y2 - top) * factor,
              margin + right * factor, height - margin - (y1 - top) * factor],
            Border: [0, 0, 0],
            A: { Type: 'Action', S: 'URI', URI: PDFString.of(link.url) }
          });
          annotations.push(pdf.context.register(annotation));
        }
        if (annotations.length) page.node.set(window.PDFLib.PDFName.of('Annots'), pdf.context.obj(annotations));
      }
      const bytes = await pdf.save();
      const objectUrl = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = objectUrl; a.download = 'website-proposal.pdf';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
    } catch (error) {
      console.error(error);
      alert('PDF download failed. Please try again or use Print or save as PDF.');
    } finally {
      button.disabled = false;
      button.textContent = label;
    }
  });
})();
