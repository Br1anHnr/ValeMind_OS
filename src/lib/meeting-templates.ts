import type { MeetingType } from "@/db/schema";

export type MeetingTemplateId =
  | "comercial"
  | "cliente_alinhamento"
  | "semanal_interna"
  | "em_branco";

export interface MeetingTemplateDef {
  id: MeetingTemplateId;
  label: string;
  shortLabel: string;
  description: string;
  defaultType: MeetingType;
  defaultTitle: string;
  html: string;
}

export const MEETING_TEMPLATES: MeetingTemplateDef[] = [
  {
    id: "comercial",
    label: "Reunião Comercial / Diagnóstico",
    shortLabel: "Comercial",
    description: "Contexto da empresa, dores, escopo discutido, orçamento e próximos passos.",
    defaultType: "comercial",
    defaultTitle: "Diagnóstico Comercial — ",
    html: `<h2>1. Contexto da empresa</h2>
<p>Resumo do negócio, momento atual e quem participou da conversa.</p>
<h2>2. Principais dores e objetivos</h2>
<ul>
  <li><p>Qual problema precisa resolver agora?</p></li>
  <li><p>O que significa sucesso para o cliente?</p></li>
</ul>
<h2>3. Escopo discutido</h2>
<p>Funcionalidades, integrações ou serviços comentados na call.</p>
<h2>4. Expectativa de prazo e investimento</h2>
<p>Faixa de orçamento mencionada, urgência e tomadores de decisão.</p>
<blockquote><p><strong>Decisões e combinados:</strong> anote aqui o que ficou acertado ao final da reunião.</p></blockquote>
<h2>5. Próximos passos</h2>
<ul data-type="taskList">
  <li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>Montar e enviar proposta comercial</p></div></li>
  <li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>Agendar call de retorno / apresentação</p></div></li>
</ul>`,
  },
  {
    id: "cliente_alinhamento",
    label: "Alinhamento / Kickoff com Cliente",
    shortLabel: "Cliente / Projeto",
    description: "Pauta, entregas revisadas, pendências do cliente, decisões e ações.",
    defaultType: "cliente",
    defaultTitle: "Alinhamento de Projeto — ",
    html: `<h2>1. Pauta da reunião</h2>
<ul>
  <li><p>Status atual do projeto</p></li>
  <li><p>Validação das entregas recentes</p></li>
</ul>
<h2>2. Pontos discutidos e feedbacks</h2>
<p>Anote observações, ajustes pedidos e validações feitas pelo cliente.</p>
<h2>3. Pendências / materiais aguardando o cliente</h2>
<ul>
  <li><p>Acessos, credenciais, textos ou aprovações pendentes</p></li>
</ul>
<blockquote><p><strong>Decisões tomadas:</strong> registre claramente o que foi aprovado ou alterado de escopo.</p></blockquote>
<h2>4. Próximas ações</h2>
<ul data-type="taskList">
  <li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>Definir próxima entrega da semana</p></div></li>
</ul>`,
  },
  {
    id: "semanal_interna",
    label: "Reunião Semanal Interna ValeMind",
    shortLabel: "Semanal Interna",
    description: "Comercial da semana, andamento dos projetos, bloqueios e metas.",
    defaultType: "interna",
    defaultTitle: "Alinhamento Semanal ValeMind",
    html: `<h2>1. Comercial &amp; Prospecção</h2>
<ul>
  <li><p>Novos leads e follow-ups prioritários</p></li>
  <li><p>Propostas em aberto para destravar</p></li>
</ul>
<h2>2. Projetos em andamento</h2>
<p>Status das entregas da semana e prazos críticos.</p>
<h2>3. Financeiro &amp; Pendências</h2>
<p>Recebimentos previstos, cobranças pendentes e contratos a emitir.</p>
<blockquote><p><strong>Decisões internas:</strong> prioridades definidas para a semana.</p></blockquote>
<h2>4. Metas e ações da semana</h2>
<ul data-type="taskList">
  <li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>Atualizar metas semanais no Dashboard</p></div></li>
</ul>`,
  },
  {
    id: "em_branco",
    label: "Documento em branco",
    shortLabel: "Em branco",
    description: "Folha limpa estilo Docs para escrever livremente durante a call.",
    defaultType: "cliente",
    defaultTitle: "Nova Reunião",
    html: `<p></p>`,
  },
];

export const MEETING_TEMPLATE_MAP = Object.fromEntries(
  MEETING_TEMPLATES.map((t) => [t.id, t])
) as Record<MeetingTemplateId, MeetingTemplateDef>;

export function getMeetingTemplateHtml(id: string | null | undefined): string {
  if (!id) return "<p></p>";
  return (
    MEETING_TEMPLATE_MAP[id as MeetingTemplateId]?.html ?? "<p></p>"
  );
}
