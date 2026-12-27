import { useEffect, useId, useRef, useState } from 'react';
import { Alert } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { Dialog, DialogFooter } from '../../components/ui/dialog';
import { choiceCardClasses } from '../../components/ui/field-styles';
import type { SharedArea } from '../links/links-api';
import { cycleReportError, fetchCycleReport, fetchCycleReportOptions, saveCycleReport, type CycleReportOptions } from './cycle-report-api';

function date(value: string) { return value.split('-').reverse().join('/'); }

export function CycleReportButton({ patientId }: { patientId?: string }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const dialogId = useId();
  const request = useRef<AbortController | null>(null);
  const selectionForRetry = useRef<SharedArea[] | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<CycleReportOptions | null>(null);
  const [selected, setSelected] = useState<SharedArea[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => () => request.current?.abort(), []);

  async function load(message = '', keepSelection = selectionForRetry.current) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    selectionForRetry.current = keepSelection;
    setOptions(null);
    setSelected([]);
    setBusy(true);
    setError(message);
    try {
      const next = await fetchCycleReportOptions(patientId, controller.signal);
      if (controller.signal.aborted) return;
      setOptions(next);
      setSelected(next.areas.map((area) => area.id).filter((area) => !keepSelection || keepSelection.includes(area)));
    } catch (err) {
      const failure = await cycleReportError(err);
      if (!controller.signal.aborted) setError(failure.message);
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  function close() {
    request.current?.abort();
    setBusy(false);
    setOpen(false);
    setOptions(null);
    setSelected([]);
    requestAnimationFrame(() => trigger.current?.focus());
  }

  async function download() {
    if (!options || !selected.length || busy) return;
    const controller = new AbortController();
    request.current = controller;
    setError('');
    setBusy(true);
    try {
      const pdf = await fetchCycleReport(patientId, options.revision, selected, controller.signal);
      if (controller.signal.aborted) return;
      saveCycleReport(pdf);
      setNotice('PDF disponível nos downloads. Abra o arquivo para ler ou imprimir.');
      setOpen(false);
      setOptions(null);
      setSelected([]);
      requestAnimationFrame(() => trigger.current?.focus());
    } catch (err) {
      const failure = await cycleReportError(err);
      if (controller.signal.aborted) return;
      if (failure.code === 'REPORT_CHANGED' || failure.status === 403 || failure.code === 'REPORT_NO_CYCLE') {
        await load('O acesso ou o ciclo mudou. Confira as opções atualizadas.', selected);
      } else {
        setError(failure.message);
      }
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return (
    <>
      <Button ref={trigger} variant="secondary" aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? dialogId : undefined} onClick={() => {
        selectionForRetry.current = undefined;
        setNotice('');
        setOpen(true);
        void load();
      }}>
        Gerar PDF do ciclo
      </Button>
      {notice && <p role="status" className="basis-full text-sm text-muted">{notice}</p>}
      {open && (
        <Dialog id={dialogId} title="Gerar PDF do ciclo" onClose={close}>
          {options && (
            <>
              <div className="flex flex-col gap-1">
                <p className="font-semibold">{date(options.period.from)} a {date(options.period.to)}</p>
                <p className="text-sm text-muted">{options.period.sessionDate ? `Consulta de ${date(options.period.sessionDate)}` : 'Ciclo em aberto, até hoje'}</p>
                {options.period.truncated && <p className="text-sm text-muted">Inclui os 42 dias mais recentes do ciclo.</p>}
              </div>
              <Alert>O PDF contém informações privadas. Depois de baixar ou imprimir, as cópias ficam fora do controle do Faísca. Guarde-as em segurança, especialmente em aparelhos compartilhados.</Alert>
              <fieldset disabled={busy} className="flex flex-col gap-2">
                <legend className="mb-2 font-semibold">{patientId ? 'Incluir áreas compartilhadas' : 'Incluir registros de'}</legend>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {options.areas.map((area) => (
                    <label key={area.id} className={`flex min-h-11 min-w-0 items-center gap-2 px-3 py-2 ${choiceCardClasses}`}>
                      <input type="checkbox" checked={selected.includes(area.id)} onChange={(event) => {
                        const checked = event.target.checked;
                        setSelected((current) => checked ? [...current, area.id] : current.filter((id) => id !== area.id));
                      }} className="size-5 shrink-0 accent-primary" />
                      <span className="min-w-0 break-words">{area.label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              {patientId && <p className="text-sm text-muted">Aparecem as áreas liberadas pelo paciente com os aceites de privacidade aplicáveis.</p>}
              <p className="text-sm text-muted">Inclui textos e informações dos registros do período. Fotos, vídeos, GIFs e links externos ficam no aplicativo.</p>
            </>
          )}
          {busy && <p role="status" className="text-sm text-muted">{options ? 'Gerando PDF…' : 'Carregando o ciclo…'}</p>}
          {error && <Alert tone="attention">{error}</Alert>}
          <DialogFooter>
            <Button variant="secondary" onClick={close}>Cancelar</Button>
            {options ? (
              <Button onClick={() => void download()} disabled={busy || selected.length === 0}>Baixar PDF</Button>
            ) : (
              <Button onClick={() => void load()} disabled={busy}>Tentar novamente</Button>
            )}
          </DialogFooter>
        </Dialog>
      )}
    </>
  );
}
