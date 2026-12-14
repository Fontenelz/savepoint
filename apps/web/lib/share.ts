/**
 * Compartilha um link do site: menu nativo no celular (toque); no desktop, copia o link.
 * Só no navegador (usa window/navigator).
 */
export async function shareLink(path: string): Promise<'shared' | 'copied' | 'error'> {
  const url = `${window.location.origin}${path}`;
  if (navigator.share && window.matchMedia('(hover: none)').matches) {
    try {
      // Só o link: com título junto, o WhatsApp mostra a prévia pequena (miniatura ao lado) em vez do banner.
      await navigator.share({ url });
    } catch {
      /* cancelado pelo usuário */
    }
    return 'shared';
  }
  try {
    await navigator.clipboard.writeText(url);
    return 'copied';
  } catch {
    return 'error';
  }
}

/** Baixa uma imagem gerada pelo site (ex.: /games/x/story) como arquivo (PNG ou JPEG). */
export async function fetchImageFile(path: string, fileName: string): Promise<File> {
  const res = await fetch(path, { cache: 'no-store' });
  if (!res.ok) throw new Error(String(res.status));
  const blob = await res.blob();
  return new File([blob], fileName, { type: blob.type || 'image/png' });
}

/**
 * Compartilha uma imagem: no celular abre o menu nativo já com o arquivo (Instagram, WhatsApp…);
 * onde o navegador não compartilha arquivos, baixa o arquivo.
 */
export async function shareImageFile(file: File): Promise<'shared' | 'downloaded'> {
  const touch = window.matchMedia('(hover: none)').matches;
  if (touch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
    } catch {
      /* cancelado pelo usuário */
    }
    return 'shared';
  }
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement('a'), { href: url, download: file.name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'downloaded';
}
