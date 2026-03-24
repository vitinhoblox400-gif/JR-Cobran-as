-- Add reminders_enabled column to invoices to support multiple reminders
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS reminders_enabled TEXT[] DEFAULT ARRAY['before_due', 'due_today', 'after_due'];

-- Add offset_days to message_templates
ALTER TABLE message_templates ADD COLUMN IF NOT EXISTS offset_days INTEGER DEFAULT 0;

-- Set default offsets for standard templates
UPDATE message_templates SET offset_days = 2 WHERE key = 'before_due_2d';
UPDATE message_templates SET offset_days = 1 WHERE key = 'before_due_1d';
UPDATE message_templates SET offset_days = 2 WHERE key = 'before_due';
UPDATE message_templates SET offset_days = 0 WHERE key = 'due_today';
UPDATE message_templates SET offset_days = -1 WHERE key = 'after_due_1d';
UPDATE message_templates SET offset_days = -3 WHERE key = 'after_due_3d';
UPDATE message_templates SET offset_days = -7 WHERE key = 'after_due_7d';
UPDATE message_templates SET offset_days = -2 WHERE key = 'after_due';

-- Update existing invoices to have some defaults if they were using scheduled_template_key
UPDATE invoices SET reminders_enabled = ARRAY[scheduled_template_key] WHERE scheduled_template_key IS NOT NULL AND reminders_enabled IS NULL;
