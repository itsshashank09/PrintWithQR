-- Review and run ONLY in the selected development project after configuring
-- its stable HTTPS backend and the Vault secret below. This is not a migration.
-- No actual cron/Vault changes have been made by preparing this template.
-- Vault secret name: printwithqr_whatsapp_worker_secret
-- Value: the SAME WHATSAPP_WORKER_SECRET stored in that backend's server env.
-- Replace the host locally; do not put the secret directly in this SQL.
select cron.schedule(
  'printwithqr-whatsapp-worker',
  '* * * * *',
  $job$
    select net.http_post(
      url := 'https://REPLACE-WITH-DEVELOPMENT-HOST/api/platform?action=whatsapp_worker',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (
          select decrypted_secret from vault.decrypted_secrets
          where name='printwithqr_whatsapp_worker_secret' limit 1
        )
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 300000
    );
  $job$
);
