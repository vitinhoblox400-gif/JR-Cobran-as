-- Customers table
CREATE TABLE IF NOT EXISTS customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Invoices table
CREATE TABLE IF NOT EXISTS invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID REFERENCES customers(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  amount DECIMAL(10,2) NOT NULL,
  due_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending', -- pending, paid, cancelled
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Message Templates table
CREATE TABLE IF NOT EXISTS message_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key TEXT UNIQUE NOT NULL,
  text TEXT NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Enable RLS on message_templates
ALTER TABLE message_templates ENABLE ROW LEVEL SECURITY;

-- Allow public access for now to ensure initialization works
DROP POLICY IF EXISTS "Allow public read on message_templates" ON message_templates;
CREATE POLICY "Allow public all on message_templates" ON message_templates FOR ALL USING (true) WITH CHECK (true);

-- Initial templates (Old and New keys for compatibility)
INSERT INTO message_templates (key, text) VALUES 
('before_due', 'Olá {{nome}}, passando para lembrar que sua cobrança de {{descricao}} no valor de R$ {{valor}} vence em {{data_vencimento}}.'),
('after_due', 'Olá {{nome}}, sua cobrança de {{descricao}} no valor de R$ {{valor}} venceu em {{data_vencimento}} e ainda consta em aberto. Assim que pagar, me avise.'),
('before_due_2d', 'Olá {{nome}}, sua fatura de {{descricao}} no valor de {{valor}} vence em 2 dias ({{data_vencimento}}). Evite multas pagando em dia!'),
('before_due_1d', 'Olá {{nome}}, lembrete: sua fatura de {{descricao}} vence amanhã, dia {{data_vencimento}}. Valor: {{valor}}.'),
('due_today', 'Olá {{nome}}, sua fatura de {{descricao}} vence HOJE ({{data_vencimento}}). Valor: {{valor}}. Já realizou o pagamento?'),
('after_due_1d', 'Olá {{nome}}, notamos que sua fatura de {{descricao}} ({{valor}}) venceu ontem. Caso já tenha pago, desconsidere.'),
('after_due_3d', 'Olá {{nome}}, sua fatura de {{descricao}} está atrasada há 3 dias. Por favor, regularize seu débito de {{valor}} para evitar suspensão dos serviços.'),
('after_due_7d', 'ATENÇÃO {{nome}}: Sua fatura de {{descricao}} está com 7 dias de atraso. Entre em contato urgente para negociar seu débito de {{valor}}.'),
('paid_confirmation', 'Obrigado {{nome}}! Confirmamos o recebimento do seu pagamento referente a {{descricao}} no valor de {{valor}}. Tenha um ótimo dia!')
ON CONFLICT (key) DO NOTHING;
