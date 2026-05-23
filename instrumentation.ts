export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const cron = await import('node-cron');
    
    // Roda a cada 1 minuto para checar disparos pendentes
    cron.schedule('* * * * *', async () => {
      console.log(`[Internal Scheduler] Acordando às ${new Date().toLocaleString('pt-BR')}`);
      
      try {
        const port = process.env.PORT || 3000;
        const baseUrl = process.env.APP_URL || `http://127.0.0.1:${port}`;
        const targetUrl = `${baseUrl}/cron-run`;
        
        console.log(`[Internal Scheduler] Avisando servidor em ${targetUrl}...`);
        
        const response = await fetch(targetUrl, {
          method: 'GET',
          headers: {
            // Bypass para a verificação de segurança (Simulando Vercel Cron)
            'x-vercel-cron': '1', 
            // Caso a secret esteja configurada:
            ...(process.env.CRON_SECRET ? { 'Authorization': `Bearer ${process.env.CRON_SECRET}` } : {})
          }
        });
        
        if (response.ok) {
          const data = await response.json();
          console.log(`[Internal Scheduler] ✅ Sucesso! Analisadas: ${data.analyzed}, Enviadas: ${data.sent}, Ignoradas: ${data.ignored}`);
        } else {
          console.error(`[Internal Scheduler] ❌ Erro: API retornou status ${response.status}`);
        }
      } catch (error: any) {
        console.error('[Internal Scheduler] ⚠️ Falha na execução da requisição:', error.message);
      }
    });

    console.log('[Internal Scheduler] 🕒 Sistema de agendamento 24/7 iniciado com sucesso!');
  }
}
