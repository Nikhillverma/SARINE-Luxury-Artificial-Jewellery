-- SARINE Phase 2: customer account security and communication preferences.
-- Run only after a fresh production backup and explicit approval.
-- This migration is additive and does not delete or rewrite customer/order data.
USE \`u517551008_sarine_db\`;

ALTER TABLE customer_sessions
  ADD COLUMN IF NOT EXISTS created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3);

CREATE TABLE IF NOT EXISTS customer_communication_preferences (
  customer_id VARCHAR(191) NOT NULL,
  email_order_updates TINYINT(1) NOT NULL DEFAULT 1,
  sms_order_updates TINYINT(1) NOT NULL DEFAULT 0,
  email_promotions TINYINT(1) NOT NULL DEFAULT 0,
  sms_promotions TINYINT(1) NOT NULL DEFAULT 0,
  email_promotions_consent_at DATETIME(3) NULL,
  sms_promotions_consent_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (customer_id),
  KEY idx_customer_communication_updated (updated_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customer_account_deletion_requests (
  id CHAR(36) NOT NULL,
  customer_id VARCHAR(191) NOT NULL,
  reason VARCHAR(1000) NULL,
  status ENUM('pending','under_review','completed','rejected','cancelled') NOT NULL DEFAULT 'pending',
  admin_notes VARCHAR(2000) NULL,
  reviewed_by_admin_id VARCHAR(191) NULL,
  reviewed_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_customer_deletion_owner (customer_id, status, created_at),
  KEY idx_customer_deletion_queue (status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SHOW COLUMNS FROM customer_sessions;
SHOW TABLES LIKE 'customer_communication_preferences';
SHOW TABLES LIKE 'customer_account_deletion_requests';
