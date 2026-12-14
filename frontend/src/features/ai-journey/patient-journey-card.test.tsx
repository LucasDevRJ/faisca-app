import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { JourneyStateResponse } from './ai-journey-api';

vi.mock('../auth/privacy-version', () => ({
  AI_JOURNEY_SHOWN: true,
  AI_SYNTHESIS_SHOWN: false,
  SHOWN_PRIVACY_VERSION: '2026-12.10',
}));

const mockSession = vi.fn();
vi.mock('../auth/use-session', () => ({
  useSession: () => mockSession(),
}));

const mockGetAiJourney = vi.fn<() => Promise<JourneyStateResponse>>();
const mockGenerateAiJourney = vi.fn();
const mockSetAiJourneyShare = vi.fn();
const mockGetTherapistPatientJourney = vi.fn();
vi.mock('./ai-journey-api', () => ({
  getAiJourney: () => mockGetAiJourney(),
  generateAiJourney: () => mockGenerateAiJourney(),
  setAiJourneyConsent: vi.fn(),
  setAiJourneyShare: (...args: unknown[]) => mockSetAiJourneyShare(...args),
  getTherapistPatientJourney: (...args: unknown[]) => mockGetTherapistPatientJourney(...args),
}));

import { PatientJourneyCard } from './patient-journey-card';
import { TherapistJourneyCard } from './therapist-journey-card';

function renderCard() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <PatientJourneyCard />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  mockSession.mockReturnValue({
    data: {
      id: 'user-1',
      name: 'Paciente Fictícia',
      email: 'paciente@faisca.test',
      profiles: { patient: true, therapist: false },
      privacyUpToDate: true,
      privacyAreas: { aiJourney: true },
    },
  });
});

describe('PatientJourneyCard', () => {
  it('começa recolhido e exibe seções, números do servidor e fontes ao abrir', async () => {
    mockGetAiJourney.mockResolvedValue({
      enabled: true,
      consented: true,
      privacyAccepted: true,
      sharePrivacyAccepted: true,
      generating: false,
      cooldownDays: 30,
      nextAvailableAt: '2027-01-12T15:00:00.000Z',
      shareableLink: { linkId: 'link-1', therapistName: 'Ana Paula', shared: false },
      analyses: [
        {
          id: 'journey-1',
          periodFrom: '2026-09-05',
          periodTo: '2026-12-10',
          status: 'PRONTA',
          generatedAt: '2026-12-13T15:00:00.000Z',
          base: {
            records: 42,
            months: 4,
            spanDays: 97,
            areas: ['ACTIVITIES', 'SLEEP_MOOD'],
            hasAboutMe: true,
          },
          monthlyMetrics: [
            {
              month: '2026-09',
              records: 10,
              avgMood: 6.0,
              avgSleepQuality: 5.5,
              avgSleepMinutes: 380,
              completedActivities: 4,
              evaluatedActions: 0,
              avgEmotionDrop: null,
            },
            {
              month: '2026-12',
              records: 12,
              avgMood: 7.5,
              avgSleepQuality: 7.0,
              avgSleepMinutes: 440,
              completedActivities: 7,
              evaluatedActions: 0,
              avgEmotionDrop: null,
            },
          ],
          content: {
            sections: [
              {
                key: 'MUDOU',
                items: [
                  {
                    kind: 'MUDANCA',
                    text: 'Nas últimas semanas as caminhadas ficaram mais frequentes.',
                    sources: [{ area: 'ACTIVITIES', id: 'act-1', date: '2026-12-10' }],
                  },
                ],
              },
              {
                key: 'SOBRE_MIM',
                items: [
                  {
                    kind: 'SOBRE_MIM',
                    text: 'Seu objetivo de criar pausas aparece conectado às atividades recentes.',
                    sources: [{ area: 'ABOUT_ME', id: 'about-1', date: null }],
                  },
                ],
              },
              { key: 'AJUDA', items: [] },
              { key: 'TEMAS', items: [] },
              { key: 'LIMITES', items: [] },
            ],
            sensitive: [],
          },
        },
      ],
    });

    const user = userEvent.setup();
    renderCard();

    const openBtn = await screen.findByRole('button', { name: 'Abrir' });
    expect(screen.queryByText(/Nas últimas semanas as caminhadas/)).not.toBeInTheDocument();

    await user.click(openBtn);
    expect(screen.getByText(/Nas últimas semanas as caminhadas/)).toBeInTheDocument();
    expect(screen.getByText(/Seu objetivo de criar pausas/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sobre mim' })).toHaveAttribute('href', '/conta');
    expect(screen.getByText(/Próxima leitura disponível em 12\/01\/2027/)).toBeInTheDocument();
  });

  it('permite gerar sob demanda quando não há leitura ainda', async () => {
    mockGetAiJourney.mockResolvedValue({
      enabled: true,
      consented: true,
      privacyAccepted: true,
      sharePrivacyAccepted: true,
      generating: false,
      cooldownDays: 30,
      nextAvailableAt: null,
      shareableLink: { linkId: 'link-1', therapistName: 'Ana Paula', shared: false },
      analyses: [],
    });
    mockSetAiJourneyShare.mockResolvedValue({ shared: true });
    mockGenerateAiJourney.mockResolvedValue({
      analysis: {
        id: 'journey-2',
        periodFrom: '2026-12-10',
        periodTo: '2026-12-10',
        status: 'BASE_INSUFICIENTE',
        generatedAt: null,
        base: { records: 1, months: 1, spanDays: 1, areas: ['ACTIVITIES'], hasAboutMe: false },
        monthlyMetrics: [],
        content: null,
      },
    });

    const user = userEvent.setup();
    renderCard();

    await user.click(await screen.findByRole('button', { name: 'Abrir' }));
    await user.click(screen.getByRole('button', { name: 'Gerar minha jornada' }));
    expect(mockGenerateAiJourney).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('checkbox', { name: /Compartilhar com Ana/i }));
    expect(mockSetAiJourneyShare).toHaveBeenCalledWith('link-1', true);
  });
});

describe('TherapistJourneyCard', () => {
  it('exibe leitura compartilhada para a psicóloga e dispara onOpenSource ao clicar na fonte', async () => {
    const onOpenSource = vi.fn();
    mockGetTherapistPatientJourney.mockResolvedValue({
      analyses: [
        {
          id: 'journey-1',
          periodFrom: '2026-09-05',
          periodTo: '2026-12-10',
          status: 'PRONTA',
          generatedAt: '2026-12-13T15:00:00.000Z',
          base: { records: 20, months: 3, spanDays: 90, areas: ['ACTIVITIES'], hasAboutMe: false },
          monthlyMetrics: [],
          content: {
            sections: [
              {
                key: 'MUDOU',
                items: [
                  {
                    kind: 'MUDANCA',
                    text: 'Mais caminhadas registradas recentemente.',
                    sources: [{ area: 'ACTIVITIES', id: 'act-1', date: '2026-12-10' }],
                  },
                ],
              },
              { key: 'SOBRE_MIM', items: [] },
              { key: 'AJUDA', items: [] },
              { key: 'TEMAS', items: [] },
              { key: 'LIMITES', items: [] },
            ],
            sensitive: [],
          },
        },
      ],
    });

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <TherapistJourneyCard patientId="pat-1" firstName="Maria" onOpenSource={onOpenSource} />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await user.click(await screen.findByRole('button', { name: 'Abrir' }));
    expect(screen.getByText(/Mais caminhadas registradas recentemente/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Atividade/i }));
    expect(onOpenSource).toHaveBeenCalledWith({ area: 'ACTIVITIES', id: 'act-1', date: '2026-12-10' });
  });
});
