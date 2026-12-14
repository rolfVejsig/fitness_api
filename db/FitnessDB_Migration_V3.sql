USE fitness_db;

CREATE TABLE IF NOT EXISTS user_goals (
    user_id INT PRIMARY KEY,
    weekly_workout_goal INT NULL,
    daily_step_goal INT NULL,
    FOREIGN KEY (user_id) REFERENCES users (user_id)
        ON DELETE CASCADE
);
