import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { Response } from 'express';
import { ZipFile } from 'yazl';
import { env } from '../../config/env.js';
import { AppError } from '../../errors/app-error.js';
import { prisma } from '../../lib/prisma.js';
import type { AuthSession } from '../../middlewares/require-auth.js';
import { coversArea } from '../auth/privacy.js';
import { createAiJourneyService } from '../ai-journey/ai-journey.service.js';
import { createAiSynthesisService } from '../ai-synthesis/ai-synthesis.service.js';
import { createReadReceiptsService } from '../read-receipts/read-receipts.service.js';
import { listPatientConsultationInvites } from '../practice/practice-invitations.service.js';
import { assertExportSession, collectAccount, collectCommunication, collectRecords, conversationAvailable,
  createExportData, exportParticipants, type ExportData } from './account-export.data.js';
import { collectFiles, type ExportFile, type ExportStores } from './account-export.files.js';
import { renderAccountExportHtml } from './account-export.html.js';
import type { ExportScope } from './account-export.schema.js';

const README = `FAÍSCA — CÓPIA DOS MEUS DADOS\n\nExtraia o ZIP para uma pasta privada.\n- meus-dados.html: leitura offline no navegador.\n- meus-dados.json: dados estruturados, com datas ISO e identificadores de registros.\n- manifesto.json: lista de arquivos e informações sobre a cópia.\n- anexos/: arquivos processados disponíveis no Faísca (GIFs animados em MP4).\n\nA cópia cobre o conteúdo próprio registrado na conta no momento da preparação e as conversas ainda acessíveis. Os dados do Consultório sobre pacientes seguem as exportações específicas desse espaço. As credenciais de acesso, segredos, chaves técnicas, conteúdos de terceiros e dados já apagados não fazem parte da cópia. Arquivos ainda em processamento ou com falha são indicados no manifesto; o arquivo final aparece quando estiver disponível.\n\nO arquivo contém informações pessoais. Guarde em local privado e descarte quando não precisar mais.\n`;

function changed() {
  return new AppError(403, 'EXPORT_ACCESS_CHANGED', 'O acesso a uma parte da cópia mudou. Confirme sua identidade e solicite novamente.');
}

function* renderJson(data: ExportData) {
  const { sections, ...header } = data;
  yield `${JSON.stringify(header).slice(0, -1)},"sections":[`;
  for (const [sectionIndex, section] of sections.entries()) {
    if (sectionIndex) yield ',';
    yield `${JSON.stringify({ key: section.key, title: section.title }).slice(0, -1)},"rows":[`;
    for (const [rowIndex, row] of section.rows.entries()) {
      if (rowIndex) yield ',';
      yield JSON.stringify(row);
    }
    yield ']}';
  }
  yield ']}';
}

type SecurityState = { twoFactorEmail: boolean; totpEnabledAt: Date | null };

export function sameSecurityState(a: SecurityState, b: SecurityState) {
  return a.twoFactorEmail === b.twoFactorEmail && a.totpEnabledAt?.getTime() === b.totpEnabledAt?.getTime();
}

export async function prepareAccountExport(session: AuthSession, security: SecurityState, scope: ExportScope, stores: ExportStores) {
  const initial = await assertExportSession(session);
  if (!sameSecurityState(initial, security)) throw changed();
  const { userId } = session;
  const out = createExportData(scope);
  const includes = (part: ExportScope) => scope === 'all' || scope === part;
  const collected = await prisma.$transaction(async (tx) => {
    if (includes('account')) await collectAccount(tx, userId, out);
    if (includes('records')) await collectRecords(tx, userId, out);
    const availableLinks = includes('communication') ? await collectCommunication(tx, userId, out) : [];
    const attachments = includes('files') ? await collectFiles(tx, userId, stores) : { files: [], metadata: [] };
    if (includes('files')) out.add('attachments', 'Arquivos e anexos', attachments.metadata);
    return { availableLinks, ...attachments };
  }, { isolationLevel: 'RepeatableRead', timeout: 60_000 });

  // Reaproveita as projeções públicas para os conteúdos que dependem de permissões ou de fontes
  // ainda existentes; nunca lê o texto oculto da síntese ou as anotações clínicas da profissional.
  const accessibleDerived = async () => {
    if (!includes('records') || !initial.hasPatientProfile) return null;
    const receipts = coversArea(initial.privacyVersion, 'readReceipts')
      ? (await createReadReceiptsService().list(userId)).receipts : [];
    const syntheses = (await createAiSynthesisService(env.AI_SYNTHESIS_ENABLED === 'true').listForPatient(userId, initial.privacyVersion)).syntheses;
    const journey = await createAiJourneyService({ enabled: env.AI_JOURNEY_ENABLED === 'true', provider: null, monthlyLimit: 0 })
      .getState(userId, initial.privacyVersion, { repairStale: false });
    return { receipts, syntheses, journey: journey.analyses };
  };
  const derived = await accessibleDerived();
  if (derived) {
    out.add('readReceipts', 'Leituras compartilhadas comigo', derived.receipts);
    out.add('syntheses', 'Sínteses compartilhadas comigo', derived.syntheses);
    out.add('journey', 'Minha jornada com IA', derived.journey);
  }
  const accessibleInvites = async () => (includes('communication') && initial.hasPatientProfile && coversArea(initial.privacyVersion, 'appointmentSchedule'))
    ? (await listPatientConsultationInvites(userId)).map(({ id, startsAt, status }) => ({ id, startsAt, status })) : [];
  const invites = await accessibleInvites();
  if (includes('communication') && initial.hasPatientProfile) out.add('consultationInvitations', 'Convites de consulta disponíveis', invites);

  async function assertStillAllowed(recheckDerived = false) {
    const current = await assertExportSession(session);
    if (!sameSecurityState(current, security) || current.privacyVersion !== initial.privacyVersion
      || current.hasPatientProfile !== initial.hasPatientProfile || current.hasTherapistProfile !== initial.hasTherapistProfile) throw changed();
    if (collected.availableLinks.length) {
      const rows = await prisma.therapistLink.findMany({ where: { id: { in: collected.availableLinks } },
        select: { id: true, patientId: true, therapistId: true, revokedAt: true, ...exportParticipants } });
      if (rows.length !== collected.availableLinks.length || !rows.every((link) => conversationAvailable(link, userId))) throw changed();
    }
    if (recheckDerived && derived && JSON.stringify(await accessibleDerived()) !== JSON.stringify(derived)) throw changed();
    if (recheckDerived && JSON.stringify(await accessibleInvites()) !== JSON.stringify(invites)) throw changed();
  }
  await assertStillAllowed(true);
  return { data: out.data, files: collected.files, metadata: collected.metadata, assertStillAllowed };
}

export async function streamAccountExport(res: Response, prepared: Awaited<ReturnType<typeof prepareAccountExport>>) {
  const zip = new ZipFile();
  const output = zip.outputStream as Readable;
  const abort = new AbortController();
  let active: Readable | undefined;
  const stop = () => { abort.abort(); active?.destroy(); };
  res.once('close', stop);
  const deadline = setTimeout(() => { stop(); res.destroy(); }, 10 * 60 * 1000);
  deadline.unref();
  // O yazl emite erros no objeto ZipFile. Encerrar o fluxo sem índice central evita um ZIP
  // aparentemente completo quando um anexo foi apagado ou o armazenamento caiu.
  zip.on('error', () => output.destroy(new Error('Falha ao gerar cópia.')));
  function append(file: ExportFile, compress = false, recheckDerived = false) {
    zip.addReadStreamLazy(file.path, { compress }, (callback) => {
      void (async () => {
        if (abort.signal.aborted) throw changed();
        await prepared.assertStillAllowed(recheckDerived);
        const stream = await file.open();
        if (abort.signal.aborted) { stream.destroy(); throw changed(); }
        active = stream;
        // O yazl não propaga todo erro emitido pelo fluxo de origem. Nunca deixar o download
        // pendurado nem escrever um índice central válido depois de perder um arquivo.
        stream.on('error', () => output.destroy(new Error('Arquivo indisponível.')));
        try { await prepared.assertStillAllowed(recheckDerived); } catch (error) { stream.destroy(); throw error; }
        if (abort.signal.aborted) { stream.destroy(); throw changed(); }
        callback(null, stream);
      })().catch(() => callback(new Error('Arquivo indisponível.'), Readable.from([])));
    });
  }

  // Preparação e verificação anteriores aos cabeçalhos permitem responder com erro normal.
  res.attachment('faisca-meus-dados.zip').type('application/zip');
  res.set({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
  append({ path: 'leia-me.txt', open: async () => Readable.from([README]) }, true);
  append({ path: 'meus-dados.json', open: async () => Readable.from(renderJson(prepared.data)) }, true, true);
  append({ path: 'meus-dados.html', open: async () => Readable.from(renderAccountExportHtml(prepared.data)) }, true, true);
  for (const file of prepared.files) append(file);
  append({ path: 'manifesto.json', open: async () => Readable.from([JSON.stringify({
    schemaVersion: 1, exportedAt: prepared.data.exportedAt, scope: prepared.data.scope, files: prepared.metadata,
  }, null, 2)]) }, true);
  zip.end();
  try { await pipeline(output, res, { signal: abort.signal }); }
  catch { active?.destroy(); res.destroy(); }
  finally { clearTimeout(deadline); res.off('close', stop); }
}
