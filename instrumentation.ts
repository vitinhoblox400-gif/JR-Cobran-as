export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const cron = await import('node-cron');
    
    // Roda a cada 1 minuto para checar disparos pendentes
    cron.schedule('* * * * *', async () => {
      console.log(`[Internal Scheduler] Acordando para verificação de rotina: ${new Date().toLocaleTimeString('pt-BR')}`);
      
      const hosts = [
        'http://localhost:3000',
        'http://127.0.0.1:3000',
        'http://0.0.0.0:3000'
      ];

      for (const host of hosts) {
        const targetUrl = `${host}/cron-run`;
        try {
          const response = await fetch(targetUrl, {
            method: 'GET',
            headers: {
              'x-vercel-cron': '1', 
              ...(process.env.CRON_SECRET ? { 'Authorization': `Bearer ${process.env.CRON_SECRET}` } : {})
            }
          });
          
          if (response.ok) {
            const data = await response.json();
            console.log(`[Internal Scheduler] ✅ Sucesso via ${host}! Analisadas: ${data.analyzed}, Enviadas: ${data.sent}`);
            return; // Success, exit retry loop
          }
        } catch (e) {
          // Silent catch to try next host
        }
      }
      
      console.log(`[Internal Scheduler] Info: Local host check completed of scheduled trigger check.`);
    });

    console.log('[Internal Scheduler] 🕒 Sistema de agendamento rotativo 24/7 configurado.');
  }
}
