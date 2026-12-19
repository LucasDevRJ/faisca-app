import { describe, expect, it } from 'vitest';
import { dayRecordAnchorId, formatRecordDate, formatShortRecordDate, measureChips, recordAnchorId, recordLinkHref, recordTitlePreview } from './record-links-format';

describe('formatação das ligações entre registros', () => {
  it('mostra a data no padrão brasileiro sem reinterpretar um valor inesperado', () => {
    expect(formatRecordDate('2026-09-23')).toBe('23/09/2026');
    expect(formatRecordDate('data inesperada')).toBe('data inesperada');
  });

  it('normaliza espaços e prefere a primeira frase curta', () => {
    expect(recordTitlePreview('  Uma   primeira frase.  A segunda frase.  ', 30)).toBe('Uma primeira frase.');
  });

  it('encurta uma frase longa sem cortar uma palavra quando possível', () => {
    expect(recordTitlePreview('Uma situação longa que descreve em detalhes o contexto do registro', 36)).toBe(
      'Uma situação longa que descreve em…',
    );
  });

  it('não divide caracteres Unicode ao encurtar um título', () => {
    expect(recordTitlePreview('🙂🙂🙂🙂🙂🙂🙂🙂🙂🙂🙂🙂🙂🙂🙂🙂🙂🙂🙂🙂🙂', 20)).toBe('🙂'.repeat(20) + '…');
  });

  it('abre o registro do paciente na área e semana corretas', () => {
    const id = '00000000-0000-4000-9000-000000000099';
    expect(recordLinkHref({ type: 'THOUGHT_RECORD', id, date: '2026-09-23' }))
      .toBe(`/pensamentos?semana=2026-09-21#${recordAnchorId(id)}`);
  });

  it('abre um registro da profissional na aba e período adequados', () => {
    const id = '00000000-0000-4000-9000-000000000099';
    const href = recordLinkHref({ type: 'ACTION', id, date: '2026-09-23' }, 'patient-id');
    const url = new URL(href, 'https://faisca.test');
    expect(url.pathname).toBe('/pacientes/patient-id');
    expect(url.searchParams.get('aba')).toBe('acao');
    expect(url.searchParams.get('semana')).toBe('2026-09-21');
    expect(url.searchParams.get('ate')).toBe('2026-09-23');
    expect(url.hash).toBe(`#${recordAnchorId(id)}`);
  });

  it('abre um registro de plano dentro do plano ao qual pertence', () => {
    const entryId = '00000000-0000-4000-9000-000000000099';
    const planId = '00000000-0000-4000-9000-000000000098';
    expect(recordLinkHref({ type: 'PLAN_ENTRY', id: entryId, parentId: planId, date: '2026-09-23' }))
      .toBe(`/planos/${planId}?semana=2026-09-21#${recordAnchorId(entryId)}`);
  });

  it('usa o dia como destino para registros de sono, humor e remédio', () => {
    expect(recordLinkHref({ type: 'MEDICATION', id: 'id', date: '2026-09-23' }))
      .toBe(`/sono-humor?semana=2026-09-21#${dayRecordAnchorId('2026-09-23')}`);
  });

  it('abre Sobre mim na área correspondente à conta', () => {
    const record = { type: 'ABOUT_ME' as const, id: 'id', date: '2026-09-23' };
    expect(recordLinkHref(record)).toBe('/conta#sobre-mim');
    expect(recordLinkHref(record, 'patient-id')).toBe('/pacientes/patient-id#patient-about-title');
  });
});

describe('formatShortRecordDate', () => {
  const today = new Date(2026, 10, 29);
  it('no ano corrente, só dia e mês', () => {
    expect(formatShortRecordDate('2026-11-29', today)).toBe('29/11');
  });
  it('em outro ano, a data inteira', () => {
    expect(formatShortRecordDate('2025-12-31', today)).toBe('31/12/2025');
  });
  it('formato inesperado volta como veio', () => {
    expect(formatShortRecordDate('amanhã', today)).toBe('amanhã');
  });
});

describe('measureChips', () => {
  it('separa as partes e tira as maiúsculas das emoções', () => {
    expect(measureChips('Crença 8/10 · TRISTEZA 8/10, OUTRA 8/10')).toEqual(['Crença 8/10', 'Tristeza 8/10, Outra 8/10']);
  });
  it('acentos nas emoções continuam certos', () => {
    expect(measureChips('ANSIEDADE 5/10 · FRUSTRAÇÃO 3/10')).toEqual(['Ansiedade 5/10', 'Frustração 3/10']);
  });
  it('uma parte só', () => {
    expect(measureChips('Tensão 7/10')).toEqual(['Tensão 7/10']);
  });
});
