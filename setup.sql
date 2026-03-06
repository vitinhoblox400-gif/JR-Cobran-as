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

-- Message Logs table
CREATE TABLE IF NOT EXISTS message_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID REFERENCES invoices(id) ON DELETE SET NULL,
  customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
  kind TEXT NOT NULL, -- before_due, after_due, paid_confirmation
  phone TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL, -- SENT, FAILED, DRAFT
  error TEXT,
  response JSONB,
  sent_at TIMESTAMPTZ DEFAULT now(),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- WhatsApp Instances table
CREATE TABLE IF NOT EXISTS whatsapp_instances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  instance_name TEXT UNIQUE NOT NULL,
  phone TEXT,
  status TEXT DEFAULT 'disconnected', -- connected, disconnected, connecting
  qr_code TEXT,
  connected_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(status);
CREATE INDEX IF NOT EXISTS idx_invoices_due_date ON invoices(due_date);
CREATE INDEX IF NOT EXISTS idx_message_logs_invoice_id ON message_logs(invoice_id);
CREATE INDEX IF NOT EXISTS idx_message_logs_kind ON message_logs(kind);
CREATE INDEX IF NOT EXISTS idx_message_logs_sent_at ON message_logs(sent_at);

-- Initial templates
INSERT INTO message_templates (key, text) VALUES 
('before_due', 'Olá {{nome}}, passando para lembrar que sua cobrança de {{descricao}} no valor de R$ {{valor}} vence em {{data_vencimento}}.'),
('after_due', 'Olá {{nome}}, sua cobrança de {{descricao}} no valor de R$ {{valor}} venceu em {{data_vencimento}} e ainda consta em aberto. Assim que pagar, me avise.'),
('paid_confirmation', 'Olá {{nome}}, pagamento confirmado com sucesso. Obrigado pela preferência! Qualquer coisa estou à disposição.')
ON CONFLICT (key) DO NOTHING;
