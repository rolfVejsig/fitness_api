USE fitness_db;

DROP TABLE IF EXISTS user_goals;
DROP TABLE IF EXISTS daily_steps;
DROP TABLE IF EXISTS workout_session_sets;
DROP TABLE IF EXISTS workout_sessions;
DROP TABLE IF EXISTS user_workout_sets;
DROP TABLE IF EXISTS workout_history;
DROP TABLE IF EXISTS user_workouts;
DROP TABLE IF EXISTS workouts;
DROP TABLE IF EXISTS routines;
DROP TABLE IF EXISTS activity_observations;
DROP TABLE IF EXISTS users;

CREATE TABLE IF NOT EXISTS users (
    user_id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL
);

CREATE TABLE IF NOT EXISTS activity_observations (
    observation_id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT,
    speed DECIMAL (3, 1),
    distance DECIMAL (5, 2),
    observation_time DATETIME,
    FOREIGN KEY (user_id) REFERENCES users (user_id)
);

CREATE TABLE IF NOT EXISTS routines (
    routine_id INT PRIMARY KEY AUTO_INCREMENT,
    routine_name VARCHAR(20),
    user_id INT,
    FOREIGN KEY (user_id) REFERENCES users (user_id)
);

CREATE TABLE IF NOT EXISTS workouts (
    workout_id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT,
    workout_name VARCHAR(20),
    muscle_group VARCHAR(12),
    FOREIGN KEY (user_id) REFERENCES users (user_id)
);

INSERT INTO workouts (workout_name, muscle_group) VALUES
('Push-ups', 'Chest'),
('Pull-ups', 'Back'),
('Squats', 'Legs'),
('Plank', 'Core'),
('Bicep Curls', 'Arms'),
('Tricep Dips', 'Arms'),
('Lunges', 'Legs'),
('Shoulder Press', 'Shoulders'),
('Deadlifts', 'Back'),
('Bench Press', 'Chest'),
('Leg Press', 'Legs'),
('Lat Pulldown', 'Back'),
('Chest Fly', 'Chest'),
('Russian Twists', 'Core'),
('Mountain Climbers', 'Core'),
('Burpees', 'Full Body'),
('Leg Raises', 'Core'),
('Dumbbell Rows', 'Back'),
('Calf Raises', 'Legs');

CREATE TABLE IF NOT EXISTS user_workouts (
    user_workout_id INT PRIMARY KEY AUTO_INCREMENT,
    routine_id INT,
    workout_id INT,
    reps INT,
    sets INT,
    weight INT,
    FOREIGN KEY (routine_id) REFERENCES routines (routine_id),
    FOREIGN KEY (workout_id) REFERENCES workouts (workout_id)
);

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

CREATE TABLE IF NOT EXISTS workout_history (
    history_id INT PRIMARY KEY AUTO_INCREMENT,
    routine_id INT,
    workout_id INT,
    reps INT,
    sets INT,
    weight INT,
    trained_day DATE,
    FOREIGN KEY (routine_id) REFERENCES routines (routine_id),
    FOREIGN KEY (workout_id) REFERENCES workouts (workout_id)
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

CREATE TABLE IF NOT EXISTS user_goals (
    user_id INT PRIMARY KEY,
    weekly_workout_goal INT NULL,
    daily_step_goal INT NULL,
    FOREIGN KEY (user_id) REFERENCES users (user_id)
        ON DELETE CASCADE
);