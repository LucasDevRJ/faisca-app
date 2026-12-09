import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { renderRoute } from '../../test/render';
import { fakeUser, loggedIn, server } from '../../test/server';
import { todayInAppZone } from '../activities/week';
import { dailyPhrase, phraseById, phrases, readPhrasesEnabled, savePhrase, savePhrasesEnabled } from './phrases';

afterEach(() => localStorage.clear());

describe('lista de frases (DEC-167)', () => {
  it('tem as 40 frases aprovadas (30 + 10 de quem cuida), sem repetição', () => {
    expect(phrases).toHaveLength(40);
    expect(new Set(phrases.map((phrase) => phrase.text)).size).toBe(40);
    expect(phrases.filter((phrase) => phrase.group === 'quemCuida').map((phrase) => phrase.id)).toEqual([
      'f31', 'f32', 'f33', 'f34', 'f35', 'f36', 'f37', 'f38', 'f39', 'f40',
    ]);
  });

  it('o paciente nunca recebe as frases de quem cuida; a profissional passa pelas 40 (DEC-171)', () => {
    const patientSeen = new Set<string>();
    const professionalSeen = new Set<string>();
    for (let day = 0; day < 40; day += 1) {
      const date = new Date(Date.UTC(2026, 0, 1 + day)).toISOString().slice(0, 10);
      patientSeen.add(dailyPhrase(date, false).id);
      professionalSeen.add(dailyPhrase(date, false, 'professional').id);
    }
    expect(patientSeen.size).toBe(30);
    expect([...patientSeen].some((id) => phraseById(id)!.group === 'quemCuida')).toBe(false);
    expect(professionalSeen.size).toBe(40);
    // Com Linguagem direta: a profissional recebe só as literais, inclusive as de quem cuida, e o paciente
    // continua sem elas.
    for (let day = 0; day < 40; day += 1) {
      const date = new Date(Date.UTC(2026, 0, 1 + day)).toISOString().slice(0, 10);
      expect(phraseById(dailyPhrase(date, true, 'professional').id)!.literal).toBe(true);
      expect(phraseById(dailyPhrase(date, true).id)!.group).not.toBe('quemCuida');
    }
    const directProfessional = new Set(
      Array.from({ length: 40 }, (_, day) =>
        dailyPhrase(new Date(Date.UTC(2026, 0, 1 + day)).toISOString().slice(0, 10), true, 'professional').id,
      ),
    );
    expect([...directProfessional].filter((id) => phraseById(id)!.group === 'quemCuida').sort()).toEqual([
      'f31', 'f32', 'f33', 'f35', 'f40',
    ]);
    // Ao salvar, só para o paciente: nunca uma frase de quem cuida.
    for (const value of [0, 0.3, 0.6, 0.999]) {
      expect(phrases.find((phrase) => phrase.text === savePhrase(false, () => value))!.group).not.toBe('quemCuida');
    }
  });

  it('cada frase tem um código fixo e único no formato que a API aceita (DEC-168)', () => {
    expect(new Set(phrases.map((phrase) => phrase.id)).size).toBe(phrases.length);
    for (const { id } of phrases) expect(id).toMatch(/^f[0-9]{2}$/);
    // Códigos guardados na gaveta não podem mudar de frase.
    expect(phraseById('f01')?.text).toBe('Hoje não precisa ser um dia grande. Pode ser só um dia habitado.');
    expect(phraseById('f07')?.text).toBe('Tudo bem não estar bem.');
    expect(phraseById('f30')?.text).toBe('Que haja leveza no seu dia, mesmo que seja só por um instante.');
    expect(phraseById('f99')).toBeUndefined();
  });

  it('não traz cobrança, celebração nem palavras que podem ferir quem está mal', () => {
    const forbidden =
      /parab[ée]ns|supere|levant|seja forte|morte|morrer|suic|desist|tudo passa|tudo vai passar|melhor|deveria|culpa|obrigad|prazo/i;
    for (const { text } of phrases) expect(text).not.toMatch(forbidden);
  });

  it('a frase do dia é a mesma o dia todo e muda no dia seguinte', () => {
    expect(dailyPhrase('2026-12-08', false)).toBe(dailyPhrase('2026-12-08', false));
    expect(dailyPhrase('2026-12-09', false)).not.toBe(dailyPhrase('2026-12-08', false));
    // Trinta dias depois, o ciclo recomeça: todas aparecem antes de repetir.
    const month = Array.from({ length: 30 }, (_, day) => dailyPhrase(`2026-01-${String(day + 1).padStart(2, '0')}`, false));
    expect(new Set(month).size).toBe(30);
  });

  it('com Linguagem direta, só aparecem as frases literais', () => {
    const literal = phrases.filter((phrase) => phrase.literal).map((phrase) => phrase.text);
    expect(literal.length).toBeGreaterThan(3);
    for (let day = 1; day <= 28; day++) {
      expect(literal).toContain(dailyPhrase(`2026-02-${String(day).padStart(2, '0')}`, true).text);
    }
    expect(literal).toContain(savePhrase(true, () => 0.99));
  });

  it('ao salvar, sorteia só entre acolhimento, gentileza e esperança', () => {
    const allowed = phrases
      .filter((phrase) => ['acolhimento', 'gentileza', 'esperanca'].includes(phrase.group))
      .map((phrase) => phrase.text);
    for (const value of [0, 0.25, 0.5, 0.75, 0.999]) expect(allowed).toContain(savePhrase(false, () => value));
  });

  it('a preferência começa ligada e é guardada por conta, neste aparelho', () => {
    expect(readPhrasesEnabled('paciente-ficticio')).toBe(true);
    savePhrasesEnabled('paciente-ficticio', false);
    expect(readPhrasesEnabled('paciente-ficticio')).toBe(false);
    expect(readPhrasesEnabled('outra-conta')).toBe(true);
    savePhrasesEnabled('paciente-ficticio', true);
    expect(readPhrasesEnabled('paciente-ficticio')).toBe(true);
  });
});

describe('telas das frases (DEC-167)', () => {
  beforeEach(() => {
    server.use(loggedIn);
  });

  it('o início mostra a frase do dia, e "Não mostrar frases" esconde e diz onde ligar de novo', async () => {
    const user = userEvent.setup();
    renderRoute('/registros');

    const card = await screen.findByRole('region', { name: 'Para hoje' });
    expect(within(card).getByText(dailyPhrase(todayInAppZone(), false).text)).toBeInTheDocument();

    await user.click(within(card).getByRole('button', { name: 'Não mostrar frases' }));
    expect(screen.queryByRole('region', { name: 'Para hoje' })).not.toBeInTheDocument();
    const notice = screen.getByText(/as frases não aparecem mais/);
    expect(notice).toHaveFocus();
    expect(within(notice).getByRole('link', { name: 'Conta › Personalização' })).toHaveAttribute(
      'href',
      '/conta/personalizacao#frases',
    );
    expect(readPhrasesEnabled(fakeUser.id)).toBe(false);
  });

  it('desligada, o início não mostra a frase', async () => {
    savePhrasesEnabled(fakeUser.id, false);
    renderRoute('/registros');
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Para hoje' })).not.toBeInTheDocument();
  });

  it('em Conta › Personalização, o interruptor liga e desliga as frases', async () => {
    const user = userEvent.setup();
    renderRoute('/conta/personalizacao');

    const toggle = await screen.findByRole('checkbox', { name: 'Mostrar frases de acolhimento' });
    expect(toggle).toBeChecked();
    await user.click(toggle);
    expect(readPhrasesEnabled(fakeUser.id)).toBe(false);
    await waitFor(() => expect(screen.getByText('Pronto, as frases não aparecem mais.')).toBeInTheDocument());
    await user.click(toggle);
    expect(readPhrasesEnabled(fakeUser.id)).toBe(true);
    expect(screen.getByText('Pronto, as frases voltaram a aparecer.')).toBeInTheDocument();
  });
});
