-- SARINE Customer Account Centre foundation.
-- This migration is intentionally separate from the application release.
-- Review and apply only after a database backup and staging verification.
-- No production database is modified by committing this file.

CREATE TABLE IF NOT EXISTS customer_wishlist_items (
  customer_id VARCHAR(191) NOT NULL,
  product_id VARCHAR(191) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (customer_id, product_id),
  KEY idx_customer_wishlist_product (product_id),
  KEY idx_customer_wishlist_created (customer_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customer_reward_accounts (
  customer_id VARCHAR(191) NOT NULL,
  balance_points BIGINT UNSIGNED NOT NULL DEFAULT 0,
  lifetime_earned BIGINT UNSIGNED NOT NULL DEFAULT 0,
  lifetime_redeemed BIGINT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (customer_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customer_reward_transactions (
  id CHAR(36) NOT NULL,
  customer_id VARCHAR(191) NOT NULL,
  transaction_type ENUM('earn','redeem','reverse','adjustment') NOT NULL,
  points_delta BIGINT NOT NULL,
  balance_after BIGINT UNSIGNED NOT NULL,
  order_id VARCHAR(191) NULL,
  reference_key VARCHAR(190) NOT NULL,
  description VARCHAR(500) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_customer_reward_reference (reference_key),
  KEY idx_customer_reward_history (customer_id, created_at),
  KEY idx_customer_reward_order (order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customer_referral_codes (
  customer_id VARCHAR(191) NOT NULL,
  referral_code VARCHAR(40) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (customer_id),
  UNIQUE KEY uq_customer_referral_code (referral_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customer_referrals (
  id CHAR(36) NOT NULL,
  referrer_customer_id VARCHAR(191) NOT NULL,
  referred_customer_id VARCHAR(191) NULL,
  referral_code VARCHAR(40) NOT NULL,
  status ENUM('pending','qualified','rewarded','rejected') NOT NULL DEFAULT 'pending',
  qualifying_order_id VARCHAR(191) NULL,
  attributed_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  qualified_at DATETIME(3) NULL,
  rewarded_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_customer_referral_code (referral_code),
  UNIQUE KEY uq_customer_referral_referred (referred_customer_id),
  KEY idx_customer_referral_owner (referrer_customer_id, created_at),
  KEY idx_customer_referral_status (status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customer_referral_rewards (
  id CHAR(36) NOT NULL,
  referral_id CHAR(36) NOT NULL,
  customer_id VARCHAR(191) NOT NULL,
  reward_type ENUM('points','voucher') NOT NULL,
  reward_amount BIGINT UNSIGNED NOT NULL,
  status ENUM('pending','issued','reversed') NOT NULL DEFAULT 'pending',
  reference_key VARCHAR(190) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  issued_at DATETIME(3) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_customer_referral_reward_reference (reference_key),
  KEY idx_customer_referral_reward_owner (customer_id, created_at),
  KEY idx_customer_referral_reward_referral (referral_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customer_vouchers (
  id CHAR(36) NOT NULL,
  customer_id VARCHAR(191) NOT NULL,
  source_type ENUM('welcome','loyalty','referral','campaign','admin','service') NOT NULL,
  source_reference VARCHAR(190) NULL,
  code VARCHAR(40) NOT NULL,
  discount_type ENUM('percentage','fixed') NOT NULL,
  discount_value INT UNSIGNED NOT NULL,
  min_order INT UNSIGNED NOT NULL DEFAULT 0,
  max_discount INT UNSIGNED NULL,
  starts_at DATETIME(3) NULL,
  expires_at DATETIME(3) NULL,
  status ENUM('available','reserved','redeemed','expired','revoked') NOT NULL DEFAULT 'available',
  redeemed_order_number VARCHAR(32) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_customer_voucher_code (code),
  KEY idx_customer_voucher_wallet (customer_id, status, expires_at),
  KEY idx_customer_voucher_source (source_type, source_reference)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customer_notifications (
  id CHAR(36) NOT NULL,
  customer_id VARCHAR(191) NOT NULL,
  notification_type VARCHAR(40) NOT NULL,
  title VARCHAR(160) NOT NULL,
  message VARCHAR(1000) NOT NULL,
  action_url VARCHAR(500) NULL,
  read_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_customer_notifications_feed (customer_id, created_at),
  KEY idx_customer_notifications_unread (customer_id, read_at, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Tie reviews to the authenticated account. Existing legacy reviews remain valid
-- with a NULL customer_id and are not reassigned to an account automatically.
ALTER TABLE product_reviews
  ADD COLUMN IF NOT EXISTS customer_id VARCHAR(191) NULL AFTER order_id;

CREATE INDEX IF NOT EXISTS idx_product_reviews_customer
  ON product_reviews (customer_id, created_at);

CREATE UNIQUE INDEX IF NOT EXISTS uq_product_review_customer_order_product
  ON product_reviews (customer_id, order_id, product_id);
