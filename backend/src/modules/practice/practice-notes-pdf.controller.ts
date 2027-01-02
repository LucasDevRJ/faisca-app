import type { RequestHandler } from 'express';
import type { RunAfterResponse } from '../../lib/background.js';
import { todayInAppZone } from '../../lib/dates.js';
import { describeDevice } from '../../lib/device.js';
import { createEmailCap } from '../../lib/email-cap.js';
import type { Mailer } from '../../lib/mailer.js';
import { getAuthSession, getAuthUser } from '../../middlewares/require-auth.js';
import { passwordAttempt, type PasswordCheck } from '../auth/password-check.js';
import { notesToken } from './practice-notes-access.controller.js';
import { createNotesPdf, summarizePracticeNotes } from './practice-notes-pdf.service.js';
import { practiceNotesPdf, practiceNotesPeriod } from './practice-notes.schema.js';
import { practicePatientIdSchema } from './practice-patients.schema.js';
import { notesPdfEmail } from './practice.emails.js';

export const showNotesSummary: RequestHandler = async (req, res) => {
  const period = practiceNotesPeriod.parse(req.query);
  res.json(await summarizePracticeNotes(getAuthUser(req).id, practicePatientIdSchema.parse(req.params.id), period));
};

// Pede a senha a cada arquivo, mesmo com os registros abertos: o que sai daqui fica fora do controle do Faísca.
export function downloadNotesPdf(mailer: Mailer, runAfterResponse: RunAfterResponse, passwordCheck: PasswordCheck): RequestHandler {
  const takeEmailSlot = createEmailCap();
  return async (req, res) => {
    const patientId = practicePatientIdSchema.parse(req.params.id);
    const { password, ...input } = practiceNotesPdf.parse(req.body);
    const { id, email, name } = await passwordCheck.confirm(passwordAttempt(req, password));
    res.locals.passwordConfirmed = true;
    const pdf = await createNotesPdf(getAuthSession(req), notesToken(req), patientId, input);

    const now = new Date();
    const device = describeDevice(req.get('user-agent'));
    // Do sexto PDF em 24 h em diante, ou se o e-mail falhar, o arquivo sai do mesmo jeito (DEC-204).
    if (takeEmailSlot(id, now.getTime())) {
      await runAfterResponse('practice-notes-pdf', () => mailer.send(notesPdfEmail(email, name, now, device)));
    }
    const label = input.type === 'COMPLETE' ? 'registros' : 'copia-paciente';
    res.attachment(`faisca-${label}-${todayInAppZone(now)}.pdf`).type('application/pdf').send(pdf);
  };
}
