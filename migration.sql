-- 1. Create Accounts Table
CREATE TABLE IF NOT EXISTS accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  plan TEXT DEFAULT 'free',
  last_cron_run TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- 2. Create Profiles Table (linked to Supabase Auth)
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  account_id UUID REFERENCES accounts(id) ON DELETE CASCADE,
  full_name TEXT,
  email TEXT,
  role TEXT DEFAULT 'admin',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- 3. Update Existing Tables to be Multi-tenant
-- Customers
ALTER TABLE customers ADD COLUMN IF NOT EXISTS account_id UUID REFERENCES accounts(id) ON DELETE CASCADE;
-- Invoices
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS account_id UUID REFERENCES accounts(id) ON DELETE CASCADE;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS scheduled_time TIME;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS scheduled_template_key TEXT;
-- Message Templates
ALTER TABLE message_templates DROP CONSTRAINT IF EXISTS message_templates_key_key;
ALTER TABLE message_templates ADD COLUMN IF NOT EXISTS account_id UUID REFERENCES accounts(id) ON DELETE CASCADE;
ALTER TABLE message_templates ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE message_templates ADD CONSTRAINT message_templates_account_key_unique UNIQUE (account_id, key);
-- Message Logs
ALTER TABLE message_logs ADD COLUMN IF NOT EXISTS account_id UUID REFERENCES accounts(id) ON DELETE CASCADE;
-- WhatsApp Instances
ALTER TABLE whatsapp_instances DROP CONSTRAINT IF EXISTS whatsapp_instances_instance_name_key;
ALTER TABLE whatsapp_instances ADD COLUMN IF NOT EXISTS account_id UUID REFERENCES accounts(id) ON DELETE CASCADE;
ALTER TABLE whatsapp_instances ADD CONSTRAINT whatsapp_instances_account_id_unique UNIQUE (account_id);

-- 4. Enable Row Level Security (RLS)
ALTER TABLE accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE message_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE message_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_instances ENABLE ROW LEVEL SECURITY;

-- 5. Create RLS Policies

-- Profiles: Users can only see their own profile
CREATE POLICY "Users can view own profile" ON profiles
  FOR SELECT USING (auth.uid() = id);

-- Accounts: Users can only see the account they belong to
CREATE POLICY "Users can view their own account" ON accounts
  FOR SELECT USING (
    id IN (SELECT account_id FROM profiles WHERE id = auth.uid())
  );

-- Customers: Filter by account_id
CREATE POLICY "Users can view their account's customers" ON customers
  FOR ALL USING (
    account_id IN (SELECT account_id FROM profiles WHERE id = auth.uid())
  );

-- Invoices: Filter by account_id
CREATE POLICY "Users can view their account's invoices" ON invoices
  FOR ALL USING (
    account_id IN (SELECT account_id FROM profiles WHERE id = auth.uid())
  );

-- Message Templates: Filter by account_id
CREATE POLICY "Users can view their account's templates" ON message_templates
  FOR ALL USING (
    account_id IN (SELECT account_id FROM profiles WHERE id = auth.uid())
  );

-- Message Logs: Filter by account_id
CREATE POLICY "Users can view their account's logs" ON message_logs
  FOR ALL USING (
    account_id IN (SELECT account_id FROM profiles WHERE id = auth.uid())
  );

-- WhatsApp Instances: Filter by account_id
CREATE POLICY "Users can view their account's whatsapp instances" ON whatsapp_instances
  FOR ALL USING (
    account_id IN (SELECT account_id FROM profiles WHERE id = auth.uid())
  );

-- 6. Functions and Triggers for Automatic Profile/Account Creation (Optional but recommended)
-- This function will be called when a new user signs up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
DECLARE
  new_account_id UUID;
BEGIN
  -- Create a new account for the user
  INSERT INTO public.accounts (name, slug)
  VALUES (COALESCE(new.raw_user_meta_data->>'full_name', 'Minha Conta'), 'conta-' || lower(substring(replace(gen_random_uuid()::text, '-', ''), 1, 8)))
  RETURNING id INTO new_account_id;

  -- Create the profile linked to the new account
  INSERT INTO public.profiles (id, account_id, full_name, email)
  VALUES (new.id, new_account_id, new.raw_user_meta_data->>'full_name', new.email);

  -- Create default templates for the new account
  INSERT INTO public.message_templates (account_id, key, name, text) VALUES 
  (new_account_id, 'before_due', 'Lembrete de Vencimento', 'Olá {{nome}}, passando para lembrar que sua cobrança de {{descricao}} no valor de R$ {{valor}} vence em {{data_vencimento}}.'),
  (new_account_id, 'before_due_2d', 'Lembrete (2 dias antes)', 'Olá {{nome}}, sua cobrança de {{descricao}} vence em 2 dias ({{data_vencimento}}).'),
  (new_account_id, 'before_due_1d', 'Lembrete (1 dia antes)', 'Olá {{nome}}, sua cobrança de {{descricao}} vence amanhã ({{data_vencimento}}).'),
  (new_account_id, 'due_today', 'Vence Hoje', 'Olá {{nome}}, sua cobrança de {{descricao}} no valor de R$ {{valor}} vence hoje! Assim que pagar, me avise.'),
  (new_account_id, 'after_due', 'Cobrança de Atraso', 'Olá {{nome}}, sua cobrança de {{descricao}} no valor de R$ {{valor}} venceu em {{data_vencimento}} e ainda consta em aberto. Assim que pagar, me avise.'),
  (new_account_id, 'after_due_1d', 'Atraso (1 dia)', 'Olá {{nome}}, sua cobrança de {{descricao}} está atrasada há 1 dia.'),
  (new_account_id, 'after_due_3d', 'Atraso (3 dias)', 'Olá {{nome}}, sua cobrança de {{descricao}} está atrasada há 3 dias.'),
  (new_account_id, 'after_due_7d', 'Atraso (7 dias)', 'Olá {{nome}}, sua cobrança de {{descricao}} está atrasada há 7 dias.'),
  (new_account_id, 'paid_confirmation', 'Pagamento Confirmado', 'Olá {{nome}}, pagamento confirmado com sucesso. Obrigado pela preferência! Qualquer coisa estou à disposição.');

  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger to call the function on signup
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 7. Update existing templates with names if they are null
UPDATE message_templates SET name = 'Lembrete de Vencimento' WHERE key = 'before_due' AND name IS NULL;
UPDATE message_templates SET name = 'Vence Hoje' WHERE key = 'due_today' AND name IS NULL;
UPDATE message_templates SET name = 'Cobrança de Atraso' WHERE key = 'after_due' AND name IS NULL;
UPDATE message_templates SET name = 'Pagamento Confirmado' WHERE key = 'paid_confirmation' AND name IS NULL;
UPDATE message_templates SET name = key WHERE name IS NULL;
