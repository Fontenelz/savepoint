// O pooler de produção tem prioridade em prisma.service.ts: nos testes, só o banco de testes.
delete process.env.DATABASE_URL_POOLED;
