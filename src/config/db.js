const mysql = require("mysql2/promise");
const { env } = require("./env");

let pool;

const getBaseConfig = () => ({
  host: env.DB_HOST,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  port: Number(env.DB_PORT),
});

const getPool = () => {
  if (!pool) {
    pool = mysql.createPool({
      ...getBaseConfig(),
      database: env.DB_NAME,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
    });
  }

  return pool;
};

const query = async (sql, params = []) => {
  const [rows] = await getPool().execute(sql, params);
  return rows;
};

const initializeDatabase = async () => {
  const connection = await mysql.createConnection(getBaseConfig());

  await connection.query(
    `CREATE DATABASE IF NOT EXISTS \`${env.DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
  );

  await connection.end();

  await query(`
    CREATE TABLE IF NOT EXISTS users (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      email VARCHAR(255) NOT NULL UNIQUE,
      password_hash VARCHAR(255) NULL,
      name VARCHAR(120) NULL,
      google_uid VARCHAR(255) NULL UNIQUE,
      apple_uid VARCHAR(255) NULL UNIQUE,
      is_verified TINYINT(1) NOT NULL DEFAULT 0,
      is_profile_complete TINYINT(1) NOT NULL DEFAULT 0,
      fcm_token TEXT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS user_otps (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      email VARCHAR(255) NOT NULL,
      purpose ENUM('signup', 'forgot_password') NOT NULL,
      otp_hash CHAR(64) NOT NULL,
      expires_at DATETIME NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY unique_email_purpose (email, purpose)
    )
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS incident_reports (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      user_id BIGINT UNSIGNED NOT NULL,
      incident_type VARCHAR(120) NOT NULL,
      stepper VARCHAR(120) NULL,
      report_title VARCHAR(255) NOT NULL,
      severity_level ENUM('low', 'medium', 'critical') NOT NULL,
      who_was_involved TEXT NOT NULL,
      what_happened TEXT NOT NULL,
      where_it_happened TEXT NOT NULL,
      when_date VARCHAR(20) NOT NULL,
      when_time VARCHAR(40) NOT NULL,
      additional_time_context TEXT NULL,
      why_did_it_happen TEXT NOT NULL,
      how_did_it_happen TEXT NOT NULL,
      generated_summary TEXT NULL,
      officer_response TEXT NULL,
      supporting_actions TEXT NULL,
      conclusion_text TEXT NULL,
      status ENUM('submitted', 'approved', 'critical') NOT NULL DEFAULT 'submitted',
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_incident_reports_user_id (user_id),
      INDEX idx_incident_reports_status (status),
      CONSTRAINT fk_incident_reports_user
        FOREIGN KEY (user_id) REFERENCES users(id)
        ON DELETE CASCADE
    )
  `);

  await query(`
    ALTER TABLE incident_reports
    MODIFY generated_summary TEXT NULL,
    MODIFY officer_response TEXT NULL,
    MODIFY supporting_actions TEXT NULL,
    MODIFY conclusion_text TEXT NULL
  `);
};

module.exports = {
  getPool,
  initializeDatabase,
  query,
};
