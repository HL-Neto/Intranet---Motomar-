-- Agenda a limpeza automática dos arquivos do chat: de hora em hora, no minuto 0.
-- Rode UMA vez no SQL Editor, depois de publicar a Edge Function "limpar-arquivos".
-- (Não fica em migrations porque depende do projeto na nuvem: pg_cron, pg_net e a URL da função.)
--
-- pg_cron = agenda tarefas dentro do banco (como um despertador)
-- pg_net  = deixa o banco fazer chamadas HTTP (aqui, chamar a Edge Function)

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- rodar de novo com o mesmo nome só atualiza o agendamento, não duplica
select cron.schedule(
    'limpar-arquivos-do-chat',
    '0 * * * *',  -- minuto 0 de toda hora
    $$
    select net.http_post(
        url := 'https://pupbucdenxiebzyecqtm.supabase.co/functions/v1/limpar-arquivos',
        body := '{}'::jsonb
    );
    $$
);

-- Para conferir depois:
--   select * from cron.job;                                  -- o agendamento
--   select * from cron.job_run_details order by start_time desc limit 5;  -- últimas execuções
--   select id, status_code, content from net._http_response order by created desc limit 5;  -- respostas da função
