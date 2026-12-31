import { isAxiosError } from 'axios';

// Baixar um PDF que a API monta na hora (DEC-199, DEC-201).

// Com a resposta esperada em Blob, o Axios entrega também o erro em JSON como Blob: aqui ele volta a ser lido.
export async function readPdfError(error: unknown) {
  if (isAxiosError(error) && error.response?.data instanceof Blob) {
    try { error.response.data = JSON.parse(await error.response.data.text()); } catch { /* usa a mensagem genérica */ }
  }
  return error;
}

export function savePdf(pdf: Blob, name: string) {
  const url = URL.createObjectURL(pdf);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  try { link.click(); } finally {
    link.remove();
    // Deixa o navegador iniciar o download antes de soltar a cópia temporária em memória.
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
