import { prisma } from './prisma.js';
import type { PushMessage, PushSender } from './web-push.js';

// Aviso de segurança nos aparelhos da conta que ligaram as notificações (DEC-091, DEC-209). `exceptSessionId` deixa
// de fora o aparelho que causou o aviso. Inscrição vencida é apagada.
export async function pushToDevices(
  pushSender: PushSender | undefined,
  userId: string,
  message: PushMessage,
  exceptSessionId?: string,
): Promise<void> {
  if (!pushSender?.configured) return;
  const subscriptions = await prisma.pushSubscription.findMany({
    // Inscrição sem sessão é de antes da DEC-089: não dá para saber de qual aparelho é, então recebe.
    where: { userId, ...(exceptSessionId && { OR: [{ sessionId: null }, { sessionId: { not: exceptSessionId } }] }) },
  });
  await Promise.all(subscriptions.map(async (subscription) => {
    if (await pushSender.send(subscription, message) !== 'expired') return;
    await prisma.pushSubscription.deleteMany({ where: { id: subscription.id, userId, updatedAt: subscription.updatedAt } });
  }));
}
