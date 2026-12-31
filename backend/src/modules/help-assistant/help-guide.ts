import { env } from '../../config/env.js';
import { RECORD_EXAMPLES } from './record-examples.js';
import { FEATURE_EXAMPLES } from './feature-examples.js';

// Seleção do guia público. Ao mudar Como funciona, revisar este conteúdo e a versão.
export const HELP_GUIDE_VERSION = '2026-12-27.1';
export const HELP_REFERENCE_GUIDE = [
  { id: 'o-que-e', title: 'O que é o Faísca?', text: 'O Faísca é um aplicativo para registrar o que acontece entre consultas e organizar os assuntos que você quer levar à sessão. Você escolhe o que compartilhar com cada profissional vinculada.' },
  { id: 'entre-consultas', title: 'Como o Faísca me ajuda na terapia?', text: 'O Faísca ajuda a lembrar o que aconteceu e a escolher assuntos para a sessão. Por exemplo, anote um pensamento no dia em que ele surgiu. Depois, toque em “Quero conversar na próxima sessão” para marcar o registro. Sua psicóloga vê a prioridade em “Para ler” se o vínculo estiver ativo, Pensamentos estiver compartilhado com ela e os aceites estiverem em dia.' },
  { id: 'funcionalidades', title: 'O que posso fazer no app?', text: 'Para registrar, use Atividades, Pensamentos, Tensão, Ação, Tarefas, Sono e humor ou Meus Planos. Para organizar o que quer conversar na consulta, veja a agenda, busque e ligue registros ou monte a pauta da próxima sessão. Para treinar o reconhecimento de padrões de pensamento, use Praticar. Profissionais vinculadas podem acompanhar as áreas compartilhadas. As duas pessoas também podem trocar mensagens com vínculo ativo e os aceites em dia.' },
  { id: 'praticar', title: 'Praticar', text: 'Depois de entrar, abra Praticar, no menu, para treinar o reconhecimento de padrões de pensamento, como tudo ou nada, leitura mental e catastrofização, com exemplos inventados. Aparece um exemplo por vez: marque os padrões que acha que aparecem, ou Não tenho certeza, e toque em Ver explicação. Depois, escolha Mais um exemplo ou pare quando quiser. Não tem nota nem certo ou errado, e nada do que você marca fica guardado. Pacientes, psicólogas e psiquiatras podem usar. É material educativo e não substitui a terapia.' },
  { id: 'conta', title: 'Criar sua conta', text: 'Para começar, escolha o perfil de paciente, profissional ou ambos e confirme seu e-mail. Depois de entrar, você pode ajustar Personalização, Acessibilidade e Notificações em Conta.' },
  { id: 'som-ao-salvar', title: 'Som e vibração ao salvar', text: 'Ao salvar um pensamento, episódio de tensão, atividade ou Ação finalizada, o cartão guardado ganha um ✓ discreto. Isso vale também para Não aconteceu, Não deu desta vez e Já fiz. Em Conta → Acessibilidade → Sons e vibração, escolha o som, o volume e se quer vibração, se o aparelho oferecer. Som e vibração começam desligados e valem só neste aparelho. Com Menos movimento, o ✓ aparece pronto, sem animação. O som tem sua própria preferência.' },
  { id: 'vinculo', title: 'Vínculo e privacidade', text: 'Abra Conta e procure Quem me acompanha. Escolha o que cada profissional pode ver e salve as permissões. O acesso continua enquanto o vínculo estiver ativo e os aceites correspondentes estiverem em dia. Você pode desfazer o vínculo por ali e ter uma psicóloga e uma psiquiatra vinculadas.' },
  { id: 'atividades', title: 'Atividades', text: 'Você pode registrar algo que planejou ou uma atividade que já fez. Anote a vontade antes e, ao contar como foi, indique o prazer e a realização. Depois de finalizar, a atividade fica guardada com o conteúdo original. No cartão, pode anexar até 10 fotos, com legenda e aviso de conteúdo sensível opcionais em cada uma; confira o prazo. A profissional só vê as fotos que você liberar em Conta. Se uma atividade tiver algo importante, toque em Destacar para a profissional no cartão: ela passa a aparecer na lista do que a profissional tem para ler.' },
  { id: 'pensamentos', title: 'Pensamentos', text: 'Comece pela situação e pelo pensamento que apareceu. Você pode registrar o quanto acreditou nele, as emoções, o comportamento e a consequência. Também dá para escrever uma explicação alternativa e reavaliar as emoções. Se o pensamento voltar, toque em Tive esse pensamento de novo para ligar a repetição ao registro anterior. Na dúvida sobre o exercício, converse com sua profissional.' },
  { id: 'tensao', title: 'Tensão', text: 'Na aba Tensão, você pode anotar como foi o episódio, a intensidade e o que aconteceu. Em Pensamentos e em Tensão, também dá para guardar até 3 links do que aconteceu (vídeo, post, notícia, música ou outro site), na ordem que você escolher, e eles só abrem quando você toca. Se um link pode ser pesado para rever, marque o aviso de conteúdo sensível nele: cada link tem o seu, e o link fica escondido até alguém tocar em Ver mesmo assim. Sua profissional vê essa área quando você libera o acesso. Se tiver dúvida sobre o exercício, converse com ela.' },
  { id: 'acao', title: 'Ação', text: 'Na aba Ação, você pode planejar algo de Prazer, Conexão ou Realização. Depois, toque em “Conta como foi?” para avaliar. Se não aconteceu, escolha “Não deu desta vez”. Com Linguagem direta, os botões aparecem como “Avaliar ação” e “Não realizada”. Você pode corrigir a avaliação no mesmo dia.' },
  { id: 'agenda', title: 'Consultas e ciclo', text: 'Na agenda, você encontra as datas e os horários das consultas. No dia da consulta, o ciclo continua na semana que passou durante a sessão e vira 2 horas depois do horário marcado (ou na meia-noite seguinte, para consultas à noite ou sem horário), então o dia da consulta pode aparecer nos dois ciclos. Enquanto estiver sem consulta marcada, você pode acompanhar os registros por semana.' },
  { id: 'pauta-da-sessao', title: 'Pauta da próxima sessão', text: 'Nos cartões que têm a opção, toque em Quero conversar na próxima sessão. Você pode marcar vários registros e retirar marcas da pauta atual pelo mesmo botão. A pauta fica em Meus registros. A psicóloga vê as prioridades no topo de Para ler para as áreas liberadas, com vínculo ativo e os aceites em dia. Em Para ler, a profissional pode tocar em Selecionar registros, escolher vários itens e confirmar em Marcar selecionados como lidos. Marcar como lido mantém o registro na pauta até o ciclo virar, quando ela vai para o histórico.' },
  { id: 'pdf-ciclo', title: 'Baixar ou imprimir os registros do ciclo em PDF', text: 'Em Meus registros, no ciclo atual, toque em Gerar PDF do ciclo. Escolha as áreas e toque em Baixar PDF. O documento contém os registros textuais do período, com datas em português, pode ser lido sem internet e impresso. A psicóloga vinculada tem a opção na visão do paciente, quando a agenda e as áreas estiverem liberadas e os aceites em dia. Fotos, vídeos, GIFs e links externos ficam no aplicativo. Cópias baixadas ou impressas ficam fora do controle do Faísca; guarde-as com cuidado.' },
  { id: 'planos', title: 'Meus Planos', text: 'Em Meus Planos, você pode criar perguntas e respondê-las quando uma situação acontecer. Sua psicóloga também pode criar um plano se vocês tiverem vínculo ativo, você liberar a área e os dois aceitarem o aviso correspondente. Você gerencia os planos que ficam na sua conta.' },
  { id: 'tarefas', title: 'Tarefas', text: 'Use Tarefas para anotar o que ficou combinado na consulta e escrever sua resposta. Sua profissional pode acompanhar o que você compartilhar. Se quiser editar a resposta, confira o prazo mostrado na tela.' },
  { id: 'buscar-registros', title: 'Buscar e filtrar registros', text: 'Abra Buscar nos registros. Você pode combinar texto, tipo, período, emoção e intensidade mínima. Se deixar todos os tipos desmarcados, a busca considera os tipos disponíveis. Em cada resultado, Abrir registro completo permite ler ali mesmo; Ir ao registro original abre o registro na área correspondente.' },
  { id: 'ligar-registros', title: 'Ligar registros', text: 'Se você é paciente, abra o registro e procure Registros relacionados. Toque em Ligar a outro registro e escolha qual você quer ligar. Ao criar ou editar um registro, você também pode usar o bloco Registros relacionados uma única vez no formulário. A profissional só vê a ligação se tiver acesso às duas áreas.' },
  { id: 'compartilhar-registro', title: 'Compartilhar um registro com a profissional', text: 'No cartão do seu registro, toque em Compartilhar registro. Escolha a psicóloga ou a psiquiatra que já tem acesso à área. Use Abrir menu de envio para compartilhar pelo WhatsApp ou outro aplicativo disponível no aparelho ou use Copiar mensagem e link. A mensagem só leva um link do Faísca. Para abrir o registro, a profissional escolhida precisa entrar na própria conta e continuar com acesso à área e vínculo ativo.' },
  { id: 'mensagens', title: 'Mensagens privadas', text: 'Abra Mensagens para conversar por texto com sua profissional enquanto o vínculo estiver ativo e vocês tiverem aceitado o aviso da área. Combine com ela os horários de contato. Em uma urgência, procure atendimento de urgência.' },
  { id: 'consultorio', title: 'Fichas, agenda e financeiro do Consultório', text: 'Se você é profissional convidada ao piloto, ative a verificação em duas etapas e abra Meus pacientes → Consultório · Pacientes. Leia e aceite o aviso do Consultório. Use Nova ficha para cadastrar uma pessoa, com ou sem conta no Faísca. Só você abre, edita ou arquiva a ficha que criou. Um vínculo ativo dá acesso aos registros que a pessoa liberou. Encerrar o vínculo fecha esse acesso e preserva a ficha. Em Consultório → Agenda, escolha Dia ou Semana e use Nova consulta para marcar um horário. Você pode repetir a consulta semanal ou quinzenalmente até uma data escolhida. Pacientes vinculados recebem o convite em Consultas e incluem o horário na própria agenda ao aceitar. Uma remarcação pede um novo aceite. Em Consultório → Financeiro, cada consulta que já aconteceu e não foi desmarcada aparece como a receber, com o valor da sessão guardado na ficha. Use Registrar pagamento para informar valor, data e forma, ou marque Sem cobrança. O mesmo botão aparece no detalhe de uma consulta que já aconteceu, na Agenda. Veja o resumo do mês e use Baixar planilha para salvar o mês no aparelho. Em Ano, veja quanto recebeu em cada mês, somado pela data do pagamento, e use Baixar planilha do ano. O paciente não vê nada do financeiro.' },
  { id: 'comunidade', title: 'Comunidade', text: 'Se quiser participar e tiver 18 anos ou mais, escolha um apelido ou pseudônimo ao pedir entrada na comunidade da sua psicóloga. Você pode selecionar uma figura e uma cor em Escolher figura. Depois de entrar, use Alterar figura para trocar ou voltar ao padrão. Ela aparece junto do apelido no feed e vale só na comunidade. Você pode ler postagens anteriores. Publicações e comentários passam por revisão humana. O selo Você identifica o que você escreveu. Em Seu conteúdo, o link abaixo do comentário abre a publicação, se estiver disponível. Você pode sair e pedir para voltar.' },
  { id: 'instalar', title: 'Instalar no celular', text: 'Dá para instalar o Faísca pelo navegador. No iPhone, abra o app no Safari, toque em Compartilhar e depois em Adicionar à Tela de Início. No iPhone, você precisa dessa instalação para receber notificações push. Para consultar os registros, tenha uma conexão com a internet.' },
  { id: 'seguranca', title: 'Segurança e privacidade', text: 'Em Conta, você pode gerenciar a senha e a verificação em duas etapas. Para baixar uma cópia pessoal, abra Conta → Baixar meus dados, confirme a senha e a verificação em duas etapas quando ligada, e baixe o ZIP com meus-dados.html para leitura offline, JSON e anexos disponíveis. É possível baixar por partes. Guarde a cópia em local privado. Para sair de todos os aparelhos ou excluir a conta, confirme sua senha. A exclusão apaga os dados no aplicativo. O aviso de privacidade explica como funcionam as cópias de segurança e quem trata seus dados.' },
  { id: 'perguntas', title: 'Perguntas frequentes', text: 'Esqueci minha senha fica na tela Entrar e envia instruções por e-mail. Para dúvidas sobre a conta, contate suporte@minhafaisca.com.br. Para orientação clínica, converse com sua profissional.' },
] as const;

export const HELP_AI_SYNTHESIS_SECTION = {
  id: 'sintese-ia',
  title: 'Síntese do período com IA',
  text: 'A Síntese do período com IA é opcional e vale no vínculo com a psicóloga quando os dois aceitam o aviso de privacidade e o paciente liga a opção em Conta, no cartão da psicóloga. Se desejar, o paciente também pode marcar a opção para ver uma versão curta da síntese em Meus registros (o que mais aparece, o que mudou e o que parece ajudar). O servidor prepara a síntese antes das consultas usando apenas as áreas já liberadas, com links para os registros de origem. Ela não traz diagnóstico, tratamento nem remédios, não identifica situações de crise e não substitui a avaliação da psicóloga. A psiquiatra não vê. Desligar a opção em Conta apaga as sínteses na hora.',
} as const;

export const HELP_EXAMPLES = [...RECORD_EXAMPLES, ...FEATURE_EXAMPLES];

export const HELP_GUIDE = [
  ...HELP_REFERENCE_GUIDE,
  ...HELP_EXAMPLES.map(({ id, title, fields }) => ({
    id,
    title,
    text: [title.startsWith('Exemplo fictício') ? title : `Exemplo fictício · ${title}`, ...fields.map(([label, value]) => `${label} — ${value}`)].join('\n\n'),
  })),
];

export type HelpGuideSection = { readonly id: string; readonly title: string; readonly text: string };

const ATTACHMENT_GUIDE_SECTION: HelpGuideSection = {
  id: 'imagens-gifs',
  title: 'Imagens e GIFs de Pensamentos e Tensão',
  text: 'Em Pensamentos e Tensão, você pode anexar até 10 imagens e GIFs de até 20 MB cada, com legenda opcional. Selecione vários arquivos no formulário ou no cartão no dia em que criou o registro. As imagens aparecem na galeria por padrão. Se preferir, marque o aviso de conteúdo sensível (com motivo opcional) em cada anexo para escondê-lo até alguém tocar em Ver mesmo assim. Para compartilhar com sua profissional, libere a caixa de imagens e GIFs junto da área correspondente em Conta. O GIF só se move quando você abre o reprodutor e inicia a reprodução.',
};
const ACTIVITY_MEDIA_GUIDE_SECTION: HelpGuideSection = {
  id: 'midias-atividades',
  title: 'Imagens, GIFs e vídeo da atividade',
  text: 'No cartão da atividade, adicione até dez imagens e GIFs juntos e um vídeo MP4 ou MOV separado. As imagens têm até 20 MB e os GIFs e vídeos têm até 60 segundos e 100 MB. Legenda e aviso de conteúdo sensível são opcionais por imagem ou GIF. O prazo de inclusão e remoção aparece no cartão. A profissional só vê GIFs e vídeos se você liberar Atividades e Vídeos e GIFs das atividades, com os aceites dos dois em dia. As fotos têm a própria permissão.',
};

// A seção da síntese com IA só entra no guia ativo quando AI_SYNTHESIS_ENABLED está ligada (DEC-166).
export function activeReferenceGuide(aiSynthesisEnabled = env.AI_SYNTHESIS_ENABLED === 'true'): readonly HelpGuideSection[] {
  return [...HELP_REFERENCE_GUIDE, ...(aiSynthesisEnabled ? [HELP_AI_SYNTHESIS_SECTION] : []),
    ...(env.RECORD_ATTACHMENTS_ENABLED === 'true' ? [ATTACHMENT_GUIDE_SECTION] : []),
    ...(env.ACTIVITY_VIDEOS_ENABLED === 'true' ? [ACTIVITY_MEDIA_GUIDE_SECTION] : [])];
}

export function activeHelpGuide(aiSynthesisEnabled = env.AI_SYNTHESIS_ENABLED === 'true'): readonly HelpGuideSection[] {
  return [...HELP_GUIDE, ...(aiSynthesisEnabled ? [HELP_AI_SYNTHESIS_SECTION] : []),
    ...(env.RECORD_ATTACHMENTS_ENABLED === 'true' ? [ATTACHMENT_GUIDE_SECTION] : []),
    ...(env.ACTIVITY_VIDEOS_ENABLED === 'true' ? [ACTIVITY_MEDIA_GUIDE_SECTION] : [])];
}

// Frases fixas da Faísquinha em volta dos trechos (DEC-150): tom acolhedor e breve, sem
// texto livre do modelo. Mudou aqui, mude também os testes e a SPEC "Ajuda com IA".
export const HELP_ANSWER_INTRO = 'Achei isto no guia:';
// Cumprimento ou agradecimento junto de outra intenção (DEC-162): uma abertura curta antes da resposta.
export const HELP_GUIDE_INTRO = {
  nenhum: HELP_ANSWER_INTRO,
  saudacao: `Oi! ${HELP_ANSWER_INTRO}`,
  agradecimento: 'De nada! Sobre a sua dúvida, achei isto no guia:',
} as const;
export const HELP_SOCIAL_OPENING = { nenhum: '', saudacao: 'Oi! ', agradecimento: 'De nada! ' } as const;
export const HELP_NO_SOURCE = {
  'sem-guia': 'Hmm, essa eu não encontrei no guia. Se for sobre o app, a equipe responde em suporte@minhafaisca.com.br. Se for sobre o tratamento, vale conversar com a sua profissional.',
  clinico: 'Isso é para conversar com a sua profissional, que conhece o seu caso. Aqui eu ajudo com o uso do app.',
  // Conversa com a própria Faísquinha (DEC-151): diz que é IA, para ninguém achar que é uma pessoa.
  saudacao: 'Oi! Eu sou a Faísquinha, a assistente de IA do Faísca. Posso explicar o que é o app, para que serve e o que dá para fazer nele. Também tiro dúvidas de uso com base no guia. O que você quer saber?',
  agradecimento: 'Que bom que ajudou! Se aparecer outra dúvida sobre o app, é só perguntar.',
} as const;
// Mensagem ambígua (DEC-162): com seções possíveis, elas aparecem como links logo abaixo.
export const HELP_AMBIGUOUS = {
  comOpcoes: 'Não tenho certeza do que você quis dizer. Pode ser um destes assuntos do guia? Se não for, me conta com outras palavras o que você quer fazer no app.',
  semOpcoes: 'Não entendi bem a sua dúvida. Me conta o que você quer fazer no app, por exemplo: registrar um pensamento, ligar registros ou liberar uma área para a sua profissional.',
} as const;
// Assunto fora do app, pelo tema (DEC-162). Desabafo e pedido de orientação continuam no motivo clínico.
export const HELP_OFF_TOPIC = {
  'outro-app': 'Sobre outros aplicativos eu não sei responder: eu ajudo só com o uso do Faísca. Se tiver uma dúvida sobre o app, pode me contar.',
  tarefa: 'Eu não escrevo textos nem faço tarefas fora do app: eu ajudo só com o uso do Faísca. Se quiser, explico onde anotar algo no app.',
  geral: 'Esse assunto não é sobre o Faísca, então eu não sei responder. Eu ajudo só com o uso do app.',
} as const;

// A conferência do guia deve acompanhar mudanças na página pública. A seção da síntese com IA só
// entra no guia ativo quando AI_SYNTHESIS_ENABLED está ligada (DEC-158, DEC-166); o texto da revisão
// leve entra no PR que ligar a funcionalidade (DEC-160).
export const HELP_PAGE_FINGERPRINT = '24f24ed847cb1d4aa2529d526111dd8d119b7e1781e56131f2efc593fa6a713a';
