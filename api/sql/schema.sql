-- Kreativefolio portfolio schema
-- Local XAMPP: create DB "vue_app" first, select it, then import this file
-- cPanel: select your DB, then import this file
-- Do NOT run CREATE DATABASE on shared hosting (not allowed)
-- After import, open /api/setup once to create the admin account

CREATE TABLE IF NOT EXISTS `admins` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(120) NOT NULL,
  `email` VARCHAR(190) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `admins_email_unique` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `admin_tokens` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `admin_id` INT UNSIGNED NOT NULL,
  `token` VARCHAR(80) NOT NULL,
  `expires_at` DATETIME NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `admin_tokens_token_unique` (`token`),
  KEY `admin_tokens_admin_id` (`admin_id`),
  CONSTRAINT `admin_tokens_admin_fk`
    FOREIGN KEY (`admin_id`) REFERENCES `admins` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `portfolio_items` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `slug` VARCHAR(160) NOT NULL,
  `title` VARCHAR(200) NOT NULL,
  `category` VARCHAR(80) NOT NULL DEFAULT 'Branding',
  `tags` TEXT NULL,
  `summary` TEXT NULL,
  `content` LONGTEXT NULL,
  `image` VARCHAR(500) NULL,
  `gallery` LONGTEXT NULL,
  `seo_title` VARCHAR(200) NULL,
  `seo_description` VARCHAR(320) NULL,
  `seo_keywords` VARCHAR(320) NULL,
  `is_featured` TINYINT(1) NOT NULL DEFAULT 0,
  `sort_order` INT NOT NULL DEFAULT 0,
  `is_published` TINYINT(1) NOT NULL DEFAULT 1,
  `video_url` VARCHAR(500) NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `portfolio_items_slug_unique` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `site_settings` (
  `setting_key` VARCHAR(120) NOT NULL,
  `setting_value` LONGTEXT NULL,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`setting_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO `site_settings` (`setting_key`, `setting_value`) VALUES
('seo.default_title', 'Kreativefolio | Portfolio'),
('seo.default_description', 'Selected branding, print, digital, and visual projects by Kreativefolio.'),
('seo.default_keywords', 'Kreativefolio, portfolio, branding, printing, web design'),
('seo.og_image', '/assets/media/logo/kreativegen-logo-dark.png'),
('pages.portfolio.title', 'Kreativefolio | Portfolio'),
('pages.portfolio.description', 'Selected branding, print, digital, and visual projects by Kreativefolio.'),
('pages.portfolio.hero_title', 'Selected works & brand stories'),
('pages.portfolio.hero_text', 'Branding, print, digital, and visual projects for growing businesses.')
ON DUPLICATE KEY UPDATE `setting_value` = VALUES(`setting_value`);

CREATE TABLE IF NOT EXISTS `case_sections` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `category` VARCHAR(80) NOT NULL,
  `title` VARCHAR(160) NOT NULL,
  `intro` TEXT NULL,
  `sort_order` INT NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `case_sections_category_unique` (`category`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `case_studies` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `slug` VARCHAR(160) NOT NULL,
  `title` VARCHAR(200) NOT NULL,
  `headline` VARCHAR(300) NULL,
  `category` VARCHAR(80) NOT NULL,
  `summary` TEXT NULL,
  `result` VARCHAR(240) NULL,
  `stats` LONGTEXT NULL,
  `facts` LONGTEXT NULL,
  `content` LONGTEXT NULL,
  `image` VARCHAR(500) NULL,
  `seo_title` VARCHAR(200) NULL,
  `seo_description` VARCHAR(320) NULL,
  `seo_keywords` VARCHAR(320) NULL,
  `custom_html` LONGTEXT NULL,
  `use_custom_html` TINYINT(1) NOT NULL DEFAULT 0,
  `sort_order` INT NOT NULL DEFAULT 0,
  `is_published` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `case_studies_slug_unique` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
