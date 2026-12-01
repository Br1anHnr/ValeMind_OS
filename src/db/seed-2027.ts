import "dotenv/config";
import { eq, ilike } from "drizzle-orm";
import { db, pool } from "./index";
import {
  clients,
  leads,
  projects,
  recurringTaskRoutines,
  strategicGoals,
  strategicPlanningConfig,
  strategicPortfolio,
  tasks,
  type TaskCategory,
  type TaskPriority,
} from "./schema";
import {
  DEFAULT_COMMERCIAL_TARGETS,
  DEFAULT_MRR_MILESTONES_2027,
  DEFAULT_SIMULATOR_2027,
} from "../lib/strategic";
import {
  PRIORITY_REGIONS_DEFAULT,
  PRIORITY_SEGMENTS_DEFAULT,
} from "../lib/constants";
import { syncRecurringTaskRoutines } from "../lib/routines";

async function seed2027() {
  console.log("Iniciando alimentação idempotente do Planejamento 2027...");

  // 1. Portfólio Estratégico (4 categorias editáveis)
  const portfolioDefs = [
    {
      slug: "commerce",
      name: "ValeMind Commerce",
      description:
        "E-commerce e comércio digital com base reutilizável e entregas padronizadas.",
      priority2027: true,
      reusableProduct: false,
      sortOrder: 1,
    },
    {
      slug: "connect",
      name: "ValeMind Connect",
      description:
        "Atendimento inteligente, chatbots de WhatsApp e automações comerciais.",
      priority2027: true,
      reusableProduct: false,
      sortOrder: 2,
    },
    {
      slug: "systems",
      name: "ValeMind Systems",
      description:
        "Sistemas personalizados, portais operacionais e gestão empresarial.",
      priority2027: false,
      reusableProduct: false,
      sortOrder: 3,
    },
    {
      slug: "insights",
      name: "ValeMind Insights",
      description: "Dashboards gerenciais, métricas e inteligência de negócios.",
      priority2027: false,
      reusableProduct: false,
      sortOrder: 4,
    },
  ];

  await db
    .insert(strategicPortfolio)
    .values(portfolioDefs)
    .onConflictDoNothing({ target: strategicPortfolio.slug });

  const portfolioRows = await db.select().from(strategicPortfolio);
  const portfolioBySlug = new Map(portfolioRows.map((p) => [p.slug, p.id]));
  const commerceId = portfolioBySlug.get("commerce") ?? null;
  const connectId = portfolioBySlug.get("connect") ?? null;

  // 2. Configuração 2027 (MRR milestones, simulador, metas comerciais, segmentos e regiões)
  await db
    .insert(strategicPlanningConfig)
    .values({
      year: 2027,
      mrrMilestones: DEFAULT_MRR_MILESTONES_2027,
      simulatorDefaults: DEFAULT_SIMULATOR_2027,
      commercialTargets: DEFAULT_COMMERCIAL_TARGETS,
      prioritySegments: PRIORITY_SEGMENTS_DEFAULT,
      priorityRegions: PRIORITY_REGIONS_DEFAULT,
    })
    .onConflictDoNothing({ target: strategicPlanningConfig.year });

  // 3. Metas Estratégicas 2027 (6 anuais + 4 roadmap trimestral Q1-Q4 + 5 mensais comerciais)
  const goalDefs = [
    // Anuais 2027
    {
      code: "goal-2027-revenue",
      title: "Faturamento anual 2027",
      description:
        "Receita total realizada no ano de 2027 (implantações + recorrência).",
      year: 2027,
      periodType: "anual" as const,
      quarter: null,
      month: null,
      category: "financeiro" as const,
      metricKey: "annual_revenue",
      unit: "BRL",
      targetValue: "50000.00",
      currentValue: "0.00",
      status: "em_andamento" as const,
      sortOrder: 1,
    },
    {
      code: "goal-2027-mrr",
      title: "Receita Recorrente Mensal (MRR) até Dez/2027",
      description:
        "Evoluir o MRR ativo de R$ 950 para R$ 3.100 até dezembro de 2027.",
      year: 2027,
      periodType: "anual" as const,
      quarter: null,
      month: null,
      category: "financeiro" as const,
      metricKey: "mrr",
      unit: "BRL",
      targetValue: "3100.00",
      currentValue: "0.00",
      status: "em_andamento" as const,
      sortOrder: 2,
    },
    {
      code: "goal-2027-clients",
      title: "Clientes ativos",
      description: "Expandir a carteira ativa para 8 clientes recorrentes.",
      year: 2027,
      periodType: "anual" as const,
      quarter: null,
      month: null,
      category: "comercial" as const,
      metricKey: "active_clients",
      unit: "un",
      targetValue: "8.00",
      currentValue: "0.00",
      status: "em_andamento" as const,
      sortOrder: 3,
    },
    {
      code: "goal-2027-prospecting",
      title: "Prospecção mensal estruturada",
      description: "Cadência contínua de 40 empresas prospectadas por mês.",
      year: 2027,
      periodType: "anual" as const,
      quarter: null,
      month: null,
      category: "comercial" as const,
      metricKey: "monthly_prospecting",
      unit: "un",
      targetValue: "40.00",
      currentValue: "0.00",
      status: "em_andamento" as const,
      sortOrder: 4,
    },
    {
      code: "goal-2027-products",
      title: "Produtos replicáveis consolidados",
      description:
        "Consolidar 2 bases replicáveis prioritárias (ValeMind Commerce e ValeMind Connect).",
      year: 2027,
      periodType: "anual" as const,
      quarter: null,
      month: null,
      category: "produto" as const,
      metricKey: "replicable_products",
      unit: "un",
      targetValue: "2.00",
      currentValue: "0.00",
      status: "em_andamento" as const,
      sortOrder: 5,
    },
    {
      code: "goal-2027-reserve",
      title: "Reserva financeira empresarial",
      description:
        "Construir reserva equivalente a 6 meses de custos fixos operacionais.",
      year: 2027,
      periodType: "anual" as const,
      quarter: null,
      month: null,
      category: "financeiro" as const,
      metricKey: "financial_reserve",
      unit: "meses",
      targetValue: "6.00",
      currentValue: "0.00",
      status: "em_andamento" as const,
      sortOrder: 6,
    },
    // Roadmap Trimestral Q1 - Q4
    {
      code: "roadmap-2027-q1",
      title: "Q1 — Consolidação",
      description:
        "Converter leads atuais, organizar o financeiro e iniciar prospecção estruturada.",
      year: 2027,
      periodType: "trimestral" as const,
      quarter: 1,
      month: null,
      category: "operacional" as const,
      metricKey: null,
      unit: "%",
      targetValue: "100.00",
      currentValue: "0.00",
      status: "em_andamento" as const,
      sortOrder: 11,
    },
    {
      code: "roadmap-2027-q2",
      title: "Q2 — Replicabilidade",
      description:
        "Consolidar produtos reutilizáveis, padronizar entregas e desenvolver cases.",
      year: 2027,
      periodType: "trimestral" as const,
      quarter: 2,
      month: null,
      category: "produto" as const,
      metricKey: null,
      unit: "%",
      targetValue: "100.00",
      currentValue: "0.00",
      status: "nao_iniciada" as const,
      sortOrder: 12,
    },
    {
      code: "roadmap-2027-q3",
      title: "Q3 — Expansão",
      description:
        "Ampliar a atuação regional, desenvolver parcerias e avaliar expansão da equipe.",
      year: 2027,
      periodType: "trimestral" as const,
      quarter: 3,
      month: null,
      category: "comercial" as const,
      metricKey: null,
      unit: "%",
      targetValue: "100.00",
      currentValue: "0.00",
      status: "nao_iniciada" as const,
      sortOrder: 13,
    },
    {
      code: "roadmap-2027-q4",
      title: "Q4 — Maturidade",
      description:
        "Avaliar rentabilidade, renovar contratos e planejar 2028.",
      year: 2027,
      periodType: "trimestral" as const,
      quarter: 4,
      month: null,
      category: "financeiro" as const,
      metricKey: null,
      unit: "%",
      targetValue: "100.00",
      currentValue: "0.00",
      status: "nao_iniciada" as const,
      sortOrder: 14,
    },
    // Metas Mensais Comerciais
    {
      code: "monthly-2027-prospects",
      title: "Empresas prospectadas no mês",
      description: "Meta mensal de novas empresas mapeadas e abordadas.",
      year: 2027,
      periodType: "mensal" as const,
      quarter: null,
      month: null,
      category: "comercial" as const,
      metricKey: "monthly_prospecting",
      unit: "un",
      targetValue: "40.00",
      currentValue: "0.00",
      status: "em_andamento" as const,
      sortOrder: 21,
    },
    {
      code: "monthly-2027-conversations",
      title: "Conversas iniciadas no mês",
      description: "Leads que responderam e abriram conversa qualificada.",
      year: 2027,
      periodType: "mensal" as const,
      quarter: null,
      month: null,
      category: "comercial" as const,
      metricKey: "monthly_conversations",
      unit: "un",
      targetValue: "12.00",
      currentValue: "0.00",
      status: "em_andamento" as const,
      sortOrder: 22,
    },
    {
      code: "monthly-2027-meetings",
      title: "Reuniões de diagnóstico no mês",
      description: "Calls de diagnóstico técnico e comercial agendadas/realizadas.",
      year: 2027,
      periodType: "mensal" as const,
      quarter: null,
      month: null,
      category: "comercial" as const,
      metricKey: "monthly_meetings",
      unit: "un",
      targetValue: "4.00",
      currentValue: "0.00",
      status: "em_andamento" as const,
      sortOrder: 23,
    },
    {
      code: "monthly-2027-proposals",
      title: "Propostas comerciais no mês",
      description: "Propostas enviadas para oportunidades qualificadas.",
      year: 2027,
      periodType: "mensal" as const,
      quarter: null,
      month: null,
      category: "comercial" as const,
      metricKey: "monthly_proposals",
      unit: "un",
      targetValue: "2.00",
      currentValue: "0.00",
      status: "em_andamento" as const,
      sortOrder: 24,
    },
    {
      code: "monthly-2027-wins",
      title: "Fechamentos desejados no mês",
      description: "Conversão mensal em novos projetos/contratos ativos.",
      year: 2027,
      periodType: "mensal" as const,
      quarter: null,
      month: null,
      category: "comercial" as const,
      metricKey: "monthly_closed",
      unit: "un",
      targetValue: "1.00",
      currentValue: "0.00",
      status: "em_andamento" as const,
      sortOrder: 25,
    },
  ];

  await db
    .insert(strategicGoals)
    .values(goalDefs)
    .onConflictDoNothing({ target: strategicGoals.code });

  const allGoals = await db.select().from(strategicGoals);
  const goalByCode = new Map(allGoals.filter((g) => g.code).map((g) => [g.code!, g.id]));
  const q1Id = goalByCode.get("roadmap-2027-q1") ?? null;
  const q2Id = goalByCode.get("roadmap-2027-q2") ?? null;

  // 4. Enriquecer clientes, projetos e leads existentes SEM duplicar nem sobrescrever dados já preenchidos
  const existingClients = await db.select().from(clients);
  const existingProjects = await db.select().from(projects);
  const existingLeads = await db.select().from(leads);

  const realMercadoClient = existingClients.find((c) =>
    c.company.toLowerCase().includes("real mercado")
  );
  const tobaccoClient = existingClients.find((c) =>
    c.company.toLowerCase().includes("tobacco")
  );
  const realMercadoProject = existingProjects.find((p) =>
    p.name.toLowerCase().includes("real mercado")
  );
  const tobaccoProject = existingProjects.find((p) =>
    p.name.toLowerCase().includes("tobacco")
  );

  if (commerceId) {
    for (const proj of [realMercadoProject, tobaccoProject]) {
      if (proj && !proj.portfolioCategoryId) {
        await db
          .update(projects)
          .set({ portfolioCategoryId: commerceId })
          .where(eq(projects.id, proj.id));
      }
    }
  }

  // Enriquecer os 3 leads existentes preservando potentialValue
  const chatbotLead = existingLeads.find(
    (l) =>
      l.company.toLowerCase().includes("real mercado") &&
      l.company.toLowerCase().includes("chat")
  );
  if (chatbotLead) {
    await db
      .update(leads)
      .set({
        potentialSetupValue: chatbotLead.potentialSetupValue ?? "3500.00",
        potentialMonthlyFee: chatbotLead.potentialMonthlyFee ?? "550.00",
        probability: chatbotLead.probability ?? 65,
        expectedCloseDate: chatbotLead.expectedCloseDate ?? "2027-01-31",
        expectedRecurringStartDate:
          chatbotLead.expectedRecurringStartDate ?? "2027-03-01",
        existingClientId:
          chatbotLead.existingClientId ?? realMercadoClient?.id ?? null,
        portfolioCategoryId: chatbotLead.portfolioCategoryId ?? connectId,
        segment: chatbotLead.segment ?? "Supermercados",
        region: chatbotLead.region ?? "Guaratinguetá",
      })
      .where(eq(leads.id, chatbotLead.id));
  }

  const marquesaLead = existingLeads.find((l) =>
    l.company.toLowerCase().includes("marquesa")
  );
  if (marquesaLead) {
    await db
      .update(leads)
      .set({
        potentialSetupValue: marquesaLead.potentialSetupValue ?? "4500.00",
        probability: marquesaLead.probability ?? 45,
        expectedCloseDate: marquesaLead.expectedCloseDate ?? "2027-01-25",
        portfolioCategoryId: marquesaLead.portfolioCategoryId ?? commerceId,
      })
      .where(eq(leads.id, marquesaLead.id));
  }

  const nardoLead = existingLeads.find((l) =>
    l.company.toLowerCase().includes("nardo")
  );
  if (nardoLead) {
    await db
      .update(leads)
      .set({
        potentialSetupValue: nardoLead.potentialSetupValue ?? "5000.00",
        probability: nardoLead.probability ?? 50,
        expectedCloseDate: nardoLead.expectedCloseDate ?? "2027-02-15",
        portfolioCategoryId: nardoLead.portfolioCategoryId ?? commerceId,
        segment: nardoLead.segment ?? "Lojas de acessórios",
      })
      .where(eq(leads.id, nardoLead.id));
  }

  // 5. Alimentação inicial das 34 tarefas reais de planejamento (100% idempotente via occurrenceKey)
  const initialTasks: {
    key: string;
    title: string;
    category: TaskCategory;
    priority: TaskPriority;
    dueDate: string;
    strategicGoalId: string | null;
    clientId?: string | null;
    projectId?: string | null;
    description?: string;
  }[] = [
    // Comercial (8)
    {
      key: "plan2027:com-followup-chatbot-real-mercado",
      title: "Realizar follow-up da proposta de chatbot do Real Mercado",
      category: "comercial",
      priority: "urgente",
      dueDate: "2026-12-01",
      strategicGoalId: q1Id,
      clientId: realMercadoClient?.id ?? null,
    },
    {
      key: "plan2027:com-diagnostico-nardo-vera",
      title: "Agendar reunião de diagnóstico com Nardo e Vera",
      category: "comercial",
      priority: "urgente",
      dueDate: "2026-12-01",
      strategicGoalId: q1Id,
    },
    {
      key: "plan2027:com-validar-mvp-capas",
      title: "Validar MVP de capas personalizadas",
      category: "comercial",
      priority: "alta",
      dueDate: "2026-12-04",
      strategicGoalId: q1Id,
      description: "Relacionado à oportunidade Nardo e Vera (e-commerce + capas personalizadas).",
    },
    {
      key: "plan2027:com-validar-condicoes-chatbot",
      title: "Validar condições comerciais do chatbot",
      category: "comercial",
      priority: "alta",
      dueDate: "2026-12-04",
      strategicGoalId: q1Id,
      clientId: realMercadoClient?.id ?? null,
    },
    {
      key: "plan2027:com-escopos-nardo-vera",
      title: "Estruturar escopos comerciais de Nardo e Vera",
      category: "comercial",
      priority: "alta",
      dueDate: "2026-12-08",
      strategicGoalId: q1Id,
    },
    {
      key: "plan2027:com-revisar-multifarma",
      title: "Revisar oportunidade comercial da MultiFarma",
      category: "comercial",
      priority: "media",
      dueDate: "2026-12-10",
      strategicGoalId: q1Id,
    },
    {
      key: "plan2027:com-revisar-bene",
      title: "Revisar oportunidades com a Benê",
      category: "comercial",
      priority: "media",
      dueDate: "2026-12-11",
      strategicGoalId: q1Id,
    },
    {
      key: "plan2027:com-retomar-marquesa",
      title: "Retomar negociação com a Marquesa",
      category: "comercial",
      priority: "alta",
      dueDate: "2027-01-10",
      strategicGoalId: q1Id,
    },

    // Desenvolvimento e operação (8)
    {
      key: "plan2027:dev-pendencias-real-mercado",
      title: "Revisar pendências do e-commerce Real Mercado",
      category: "desenvolvimento",
      priority: "urgente",
      dueDate: "2026-12-04",
      strategicGoalId: q1Id,
      clientId: realMercadoClient?.id ?? null,
      projectId: realMercadoProject?.id ?? null,
    },
    {
      key: "plan2027:dev-backlog-tobacco-hemp",
      title: "Revisar backlog da Tobacco Hemp",
      category: "desenvolvimento",
      priority: "alta",
      dueDate: "2026-12-04",
      strategicGoalId: q1Id,
      clientId: tobaccoClient?.id ?? null,
      projectId: tobaccoProject?.id ?? null,
    },
    {
      key: "plan2027:dev-documentar-infra",
      title: "Documentar infraestrutura e integrações dos projetos",
      category: "desenvolvimento",
      priority: "media",
      dueDate: "2026-12-11",
      strategicGoalId: q1Id,
    },
    {
      key: "plan2027:dev-validar-auth-pedidos-tobacco",
      title: "Validar autenticação, pedidos e deploy da Tobacco Hemp",
      category: "desenvolvimento",
      priority: "alta",
      dueDate: "2026-12-18",
      strategicGoalId: q1Id,
      clientId: tobaccoClient?.id ?? null,
      projectId: tobaccoProject?.id ?? null,
    },
    {
      key: "plan2027:dev-golden-image-ecommerce",
      title: "Consolidar Golden Image reutilizável de e-commerce",
      category: "desenvolvimento",
      priority: "alta",
      dueDate: "2026-12-18",
      strategicGoalId: q2Id,
      description: "Base replicável da linha ValeMind Commerce.",
    },
    {
      key: "plan2027:dev-checklist-implantacao",
      title: "Criar checklist padrão de implantação",
      category: "desenvolvimento",
      priority: "media",
      dueDate: "2026-12-18",
      strategicGoalId: q2Id,
    },
    {
      key: "plan2027:dev-modelo-onboarding",
      title: "Criar modelo de onboarding de clientes",
      category: "desenvolvimento",
      priority: "media",
      dueDate: "2026-12-22",
      strategicGoalId: q2Id,
    },
    {
      key: "plan2027:dev-base-atendimento-inteligente",
      title: "Consolidar base reutilizável de atendimento inteligente",
      category: "desenvolvimento",
      priority: "alta",
      dueDate: "2027-01-15",
      strategicGoalId: q2Id,
      description: "Base replicável da linha ValeMind Connect.",
    },

    // Financeiro (8)
    {
      key: "plan2027:fin-custos-fixos-assinaturas",
      title: "Levantar custos fixos e assinaturas",
      category: "financeiro",
      priority: "alta",
      dueDate: "2026-12-04",
      strategicGoalId: q1Id,
    },
    {
      key: "plan2027:fin-cadastrar-contratos-receber",
      title: "Cadastrar contratos e contas a receber",
      category: "financeiro",
      priority: "alta",
      dueDate: "2026-12-04",
      strategicGoalId: q1Id,
    },
    {
      key: "plan2027:fin-confirmar-inicio-mensalidades",
      title: "Confirmar início das mensalidades",
      category: "financeiro",
      priority: "alta",
      dueDate: "2026-12-04",
      strategicGoalId: q1Id,
    },
    {
      key: "plan2027:fin-apurar-valores-recebidos",
      title: "Apurar valores recebidos por projeto",
      category: "financeiro",
      priority: "alta",
      dueDate: "2026-12-07",
      strategicGoalId: q1Id,
    },
    {
      key: "plan2027:fin-validar-fluxo-caixa-2027",
      title: "Validar fluxo de caixa projetado para 2027",
      category: "financeiro",
      priority: "alta",
      dueDate: "2026-12-11",
      strategicGoalId: q1Id,
    },
    {
      key: "plan2027:fin-politica-precificacao",
      title: "Definir política de precificação e margem mínima",
      category: "financeiro",
      priority: "media",
      dueDate: "2026-12-15",
      strategicGoalId: q1Id,
    },
    {
      key: "plan2027:fin-politica-remuneracao",
      title: "Definir política de remuneração e reinvestimento",
      category: "financeiro",
      priority: "media",
      dueDate: "2026-12-18",
      strategicGoalId: q1Id,
    },
    {
      key: "plan2027:fin-politica-reserva",
      title: "Definir política de reserva financeira empresarial",
      category: "financeiro",
      priority: "alta",
      dueDate: "2026-12-18",
      strategicGoalId: q1Id,
    },

    // Estratégia e marketing (10)
    {
      key: "plan2027:est-mapear-20-supermercados",
      title: "Mapear 20 supermercados da região",
      category: "estrategia",
      priority: "alta",
      dueDate: "2026-12-08",
      strategicGoalId: q1Id,
    },
    {
      key: "plan2027:est-mapear-20-farmacias",
      title: "Mapear 20 farmácias e drogarias",
      category: "estrategia",
      priority: "alta",
      dueDate: "2026-12-11",
      strategicGoalId: q1Id,
    },
    {
      key: "plan2027:est-abordagens-por-segmento",
      title: "Criar abordagens comerciais por segmento",
      category: "estrategia",
      priority: "alta",
      dueDate: "2026-12-11",
      strategicGoalId: q1Id,
    },
    {
      key: "plan2027:est-mapear-20-lojas-acessorios",
      title: "Mapear 20 lojas de comércio e acessórios",
      category: "estrategia",
      priority: "media",
      dueDate: "2026-12-15",
      strategicGoalId: q1Id,
    },
    {
      key: "plan2027:est-atualizar-apresentacao",
      title: "Atualizar apresentação comercial",
      category: "estrategia",
      priority: "alta",
      dueDate: "2026-12-15",
      strategicGoalId: q1Id,
    },
    {
      key: "plan2027:est-case-real-mercado",
      title: "Desenvolver case do Real Mercado",
      category: "estrategia",
      priority: "media",
      dueDate: "2026-12-18",
      strategicGoalId: q2Id,
      clientId: realMercadoClient?.id ?? null,
      projectId: realMercadoProject?.id ?? null,
    },
    {
      key: "plan2027:est-reuniao-planejamento-socios",
      title: "Realizar reunião de planejamento anual dos sócios",
      category: "estrategia",
      priority: "urgente",
      dueDate: "2026-12-18",
      strategicGoalId: q1Id,
    },
    {
      key: "plan2027:est-case-tobacco-hemp",
      title: "Desenvolver case da Tobacco Hemp",
      category: "estrategia",
      priority: "media",
      dueDate: "2026-12-22",
      strategicGoalId: q2Id,
      clientId: tobaccoClient?.id ?? null,
      projectId: tobaccoProject?.id ?? null,
    },
    {
      key: "plan2027:est-calendario-conteudo-jan",
      title: "Definir calendário de conteúdo de janeiro",
      category: "estrategia",
      priority: "media",
      dueDate: "2026-12-22",
      strategicGoalId: q1Id,
    },
    {
      key: "plan2027:est-manual-onboarding-tecnico",
      title: "Finalizar manual de onboarding técnico",
      category: "estrategia",
      priority: "media",
      dueDate: "2027-01-15",
      strategicGoalId: q2Id,
    },
  ];

  const insertedTasks = await db
    .insert(tasks)
    .values(
      initialTasks.map((t) => ({
        title: t.title,
        category: t.category,
        priority: t.priority,
        dueDate: t.dueDate,
        status: "a_fazer" as const,
        strategicGoalId: t.strategicGoalId,
        clientId: t.clientId ?? null,
        projectId: t.projectId ?? null,
        assigneeId: null, // Sem atribuição inicial conforme solicitado
        description: t.description ?? null,
        occurrenceKey: t.key,
      }))
    )
    .onConflictDoNothing({ target: tasks.occurrenceKey })
    .returning({ id: tasks.id });

  // 6. Rotinas recorrentes (5 rotinas padrão)
  const routineDefs = [
    {
      code: "routine-mon-planejamento-semanal",
      title: "Planejamento semanal ValeMind",
      description:
        "Definir prioridades da semana, metas semanais no Dashboard e distribuição de tarefas.",
      category: "estrategia" as const,
      priority: "alta" as const,
      frequency: "semanal" as const,
      dayOfWeek: 1, // Segunda
      dayOfMonth: null,
      strategicGoalId: q1Id,
      active: true,
    },
    {
      code: "routine-tue-prospeccao-ativa",
      title: "Prospecção ativa (meta semanal)",
      description:
        "Abordar novos leads dos segmentos e cidades prioritárias do Vale do Paraíba.",
      category: "comercial" as const,
      priority: "alta" as const,
      frequency: "semanal" as const,
      dayOfWeek: 2, // Terça
      dayOfMonth: null,
      strategicGoalId: goalByCode.get("monthly-2027-prospects") ?? q1Id,
      active: true,
    },
    {
      code: "routine-thu-followups-comerciais",
      title: "Follow-ups comerciais",
      description:
        "Revisar todos os leads ativos no funil, registrar interações e avançar negociações.",
      category: "comercial" as const,
      priority: "alta" as const,
      frequency: "semanal" as const,
      dayOfWeek: 4, // Quinta
      dayOfMonth: null,
      strategicGoalId: goalByCode.get("monthly-2027-conversations") ?? q1Id,
      active: true,
    },
    {
      code: "routine-fri-fechamento-operacional",
      title: "Fechamento operacional semanal",
      description:
        "Revisar entregas concluídas, atualizar status dos projetos e desbloquear pendências.",
      category: "desenvolvimento" as const,
      priority: "media" as const,
      frequency: "semanal" as const,
      dayOfWeek: 5, // Sexta
      dayOfMonth: null,
      strategicGoalId: q1Id,
      active: true,
    },
    {
      code: "routine-monthly-fechamento-financeiro",
      title: "Fechamento financeiro e revisão de metas",
      description:
        "Conferir recebimentos, despesas fixas, reserva financeira e progresso das metas 2027.",
      category: "financeiro" as const,
      priority: "urgente" as const,
      frequency: "mensal" as const,
      dayOfWeek: null,
      dayOfMonth: 1,
      strategicGoalId: goalByCode.get("goal-2027-revenue") ?? q1Id,
      active: true,
    },
  ];

  await db
    .insert(recurringTaskRoutines)
    .values(routineDefs)
    .onConflictDoNothing({ target: recurringTaskRoutines.code });

  const generatedRoutineTasks = await syncRecurringTaskRoutines({ force: true });

  console.log(
    `Alimentação 2027 concluída! Novas tarefas de planejamento: ${insertedTasks.length}, ocorrências de rotinas geradas: ${generatedRoutineTasks}.`
  );
  // Keep reference to ilike unused check clean
  void ilike;
}

seed2027()
  .catch((err) => {
    console.error("Erro ao alimentar dados 2027:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
