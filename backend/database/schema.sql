-- Run via `npm run db:init` (creates the database, then these tables).

CREATE TABLE IF NOT EXISTS users (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS trips (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  code             CHAR(6) NOT NULL UNIQUE,
  name             VARCHAR(120) NOT NULL,
  owner_id         INT NOT NULL,
  destination_lat  DOUBLE NULL,
  destination_lng  DOUBLE NULL,
  destination_name VARCHAR(200) NULL,
  status           ENUM('planned','active','ended') NOT NULL DEFAULT 'planned',
  created_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (owner_id) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS trip_members (
  trip_id   INT NOT NULL,
  user_id   INT NOT NULL,
  role      ENUM('owner','member') NOT NULL DEFAULT 'member',
  joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (trip_id, user_id),
  FOREIGN KEY (trip_id) REFERENCES trips(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS stops (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  trip_id    INT NOT NULL,
  name       VARCHAR(120) NOT NULL,
  lat        DOUBLE NOT NULL,
  lng        DOUBLE NOT NULL,
  radius_m   INT NOT NULL DEFAULT 100,
  seq        INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_stops_trip (trip_id),
  FOREIGN KEY (trip_id) REFERENCES trips(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Sampled history only (about one row per member per 30 s), not every GPS ping.
CREATE TABLE IF NOT EXISTS location_samples (
  id      BIGINT AUTO_INCREMENT PRIMARY KEY,
  trip_id INT NOT NULL,
  user_id INT NOT NULL,
  lat     DOUBLE NOT NULL,
  lng     DOUBLE NOT NULL,
  speed   DOUBLE NULL,
  ts      BIGINT NOT NULL,
  INDEX idx_samples_trip_ts (trip_id, ts),
  FOREIGN KEY (trip_id) REFERENCES trips(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Every engine event (separation start/end per detector, signal lost/recovered).
CREATE TABLE IF NOT EXISTS alerts (
  id         BIGINT AUTO_INCREMENT PRIMARY KEY,
  trip_id    INT NOT NULL,
  user_id    INT NULL,
  type       VARCHAR(40) NOT NULL,
  detector   VARCHAR(20) NULL,
  detail     JSON NULL,
  created_at TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_alerts_trip (trip_id, created_at),
  FOREIGN KEY (trip_id) REFERENCES trips(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ETA predictions (about one per member per 30 s). Compare predicted_at + predicted_duration_s
-- with the matching arrival event in `alerts` to measure ETA error. Compare source = 'tomtom' and 'osrm' separately.
CREATE TABLE IF NOT EXISTS eta_log (
  id                   BIGINT AUTO_INCREMENT PRIMARY KEY,
  trip_id              INT NOT NULL,
  user_id              INT NOT NULL,
  target_type          ENUM('stop','destination') NOT NULL,
  target_id            INT NULL,
  predicted_at         BIGINT NOT NULL,
  predicted_duration_s INT NOT NULL,
  source               VARCHAR(12) NOT NULL,
  INDEX idx_eta_trip (trip_id, user_id, predicted_at),
  FOREIGN KEY (trip_id) REFERENCES trips(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Trip chat: text messages and short voice notes (audio is a data URL).
CREATE TABLE IF NOT EXISTS messages (
  id         BIGINT AUTO_INCREMENT PRIMARY KEY,
  trip_id    INT NOT NULL,
  user_id    INT NOT NULL,
  text       VARCHAR(500) NULL,
  audio      MEDIUMTEXT NULL,
  duration_s INT NULL,
  ts         BIGINT NOT NULL,
  INDEX idx_messages_trip (trip_id, id),
  FOREIGN KEY (trip_id) REFERENCES trips(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;