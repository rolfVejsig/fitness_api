USE fitness_db;

CREATE TABLE IF NOT EXISTS user_workout_sets (
    set_id INT AUTO_INCREMENT PRIMARY KEY,
    user_workout_id INT NOT NULL,
    set_number INT NOT NULL,
    reps INT NULL,
    weight DECIMAL(7, 2) NULL,
    UNIQUE KEY uq_user_workout_set (user_workout_id, set_number),
    FOREIGN KEY (user_workout_id) REFERENCES user_workouts (user_workout_id)
        ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS workout_sessions (
    session_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    routine_id INT NULL,
    routine_name VARCHAR(20) NOT NULL,
    started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at DATETIME NULL,
    duration_seconds INT NULL,
    FOREIGN KEY (user_id) REFERENCES users (user_id)
        ON DELETE CASCADE,
    FOREIGN KEY (routine_id) REFERENCES routines (routine_id)
        ON DELETE SET NULL,
    INDEX idx_workout_sessions_user_completed (user_id, completed_at)
);

CREATE TABLE IF NOT EXISTS workout_session_sets (
    session_set_id INT AUTO_INCREMENT PRIMARY KEY,
    session_id INT NOT NULL,
    workout_id INT NULL,
    exercise_name VARCHAR(20) NOT NULL,
    muscle_group VARCHAR(12) NOT NULL,
    set_number INT NOT NULL,
    reps INT NULL,
    weight DECIMAL(7, 2) NULL,
    FOREIGN KEY (session_id) REFERENCES workout_sessions (session_id)
        ON DELETE CASCADE,
    FOREIGN KEY (workout_id) REFERENCES workouts (workout_id)
        ON DELETE SET NULL,
    INDEX idx_workout_session_sets_session (session_id)
);

CREATE TABLE IF NOT EXISTS daily_steps (
    user_id INT NOT NULL,
    step_date DATE NOT NULL,
    steps INT NOT NULL DEFAULT 0,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, step_date),
    FOREIGN KEY (user_id) REFERENCES users (user_id)
        ON DELETE CASCADE
);
