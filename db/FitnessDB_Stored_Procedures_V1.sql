USE fitness_db;

DROP PROCEDURE IF EXISTS create_user;
DROP PROCEDURE IF EXISTS get_user_id;
DROP PROCEDURE IF EXISTS get_user_by_login;
DROP PROCEDURE IF EXISTS update_user;
DROP PROCEDURE IF EXISTS delete_user;
DROP PROCEDURE IF EXISTS get_workouts;
DROP PROCEDURE IF EXISTS create_activity;
DROP PROCEDURE IF EXISTS get_routines_by_user;
DROP PROCEDURE IF EXISTS create_routine;
DROP PROCEDURE IF EXISTS update_routine;
DROP PROCEDURE IF EXISTS delete_routine;
DROP PROCEDURE IF EXISTS create_user_workout;
DROP PROCEDURE IF EXISTS get_user_workouts_by_routine;
DROP PROCEDURE IF EXISTS delete_user_workout;
DROP PROCEDURE IF EXISTS create_history_workout;
DROP PROCEDURE IF EXISTS get_workout_history_by_routine;
DROP PROCEDURE IF EXISTS delete_history_workout;
DROP PROCEDURE IF EXISTS delete_workout_history;
DROP PROCEDURE IF EXISTS create_costum_workout;
DROP PROCEDURE IF EXISTS delete_costum_workout;

DELIMITER //

-- User procedures

CREATE PROCEDURE create_user(IN p_username VARCHAR(50), IN p_email VARCHAR(255), IN p_password_hash VARCHAR(255)
)
BEGIN
    INSERT INTO users (username, email, password_hash)
    VALUES (p_username, p_email, p_password_hash);
    SELECT LAST_INSERT_ID() AS id;
END //

CREATE PROCEDURE get_user_id (IN p_username VARCHAR(50), IN p_email VARCHAR(255))
BEGIN
SELECT user_id FROM users
WHERE username = p_username OR email = p_email;
END//

CREATE PROCEDURE get_user_by_login(IN p_login VARCHAR(255))
BEGIN
    SELECT user_id AS id, username, email, password_hash
    FROM users
    WHERE email = p_login
       OR username = p_login
    LIMIT 1;
END //

CREATE PROCEDURE update_user (IN p_user_id INT, IN p_username VARCHAR(50), IN p_email VARCHAR(255))
BEGIN
UPDATE users
SET username = p_username, email = p_email
WHERE user_id = p_user_id;
END//

CREATE PROCEDURE delete_user (IN p_user_id INT)
BEGIN
DELETE FROM users
WHERE user_id = p_user_id;
END//

CREATE PROCEDURE create_activity (IN p_user_id INT, IN p_speed DECIMAL (3, 1), IN p_distance DECIMAL (5, 2), IN p_observation_time DATETIME)
BEGIN 
INSERT INTO activity_observations (user_id, speed, distance, observation_time)
VALUES (p_user_id, p_speed, p_distance, p_observation_time);
END//

-- Routine procedures

CREATE PROCEDURE get_routines_by_user (IN p_user_id INT)
BEGIN
SELECT * FROM routines
WHERE user_id = p_user_id;
END//

CREATE PROCEDURE create_routine(IN p_routine_name VARCHAR(20), IN p_user_id INT)
BEGIN
INSERT INTO routines (routine_name, user_id)
VALUES (p_routine_name, p_user_id);
SELECT LAST_INSERT_ID() AS id;
END//

CREATE PROCEDURE update_routine(IN p_routine_id INT, IN p_new_name VARCHAR(20))
BEGIN
UPDATE routines SET routine_name = p_new_name
WHERE routine_id = p_routine_id;
END//

CREATE PROCEDURE delete_routine (IN p_routine_id INT)
BEGIN
DELETE FROM routines
WHERE Routine_id = p_routine_id;
END//


-- Workout procedures

CREATE PROCEDURE get_workouts(IN p_user_id INT)
BEGIN
    SELECT workout_id, workout_name, muscle_group FROM workouts
    WHERE user_id = p_user_id OR user_id IS NULL;
END //

CREATE PROCEDURE create_user_workout (IN p_routine_id INT, IN p_workout_id INT, IN p_reps INT, IN p_sets INT, IN p_weight INT)
BEGIN
INSERT INTO user_workouts (routine_id, workout_id, reps, sets, weight)
VALUES (p_routine_id, p_workout_id, p_reps, p_sets, p_weight);
SELECT LAST_INSERT_ID() AS id;
END//

CREATE PROCEDURE get_user_workouts_by_routine (IN p_routine_id INT)
BEGIN
SELECT user_workout_id, user_workouts.workout_id, workout_name,
       muscle_group, reps, sets, weight
FROM user_workouts
LEFT JOIN workouts ON workouts.workout_id = user_workouts.workout_id
WHERE user_workouts.routine_id = p_routine_id
ORDER BY user_workout_id;
END//

CREATE PROCEDURE delete_user_workout (IN p_user_workout_id INT)
BEGIN
DELETE FROM user_workouts
WHERE user_workouts.user_workout_id = p_user_workout_id;
END//

CREATE PROCEDURE create_history_workout (IN p_routine_id INT, IN p_workout_id INT, IN p_reps INT, IN p_sets INT, IN p_weight INT, IN p_trained_day DATE)
BEGIN
INSERT INTO workout_history (routine_id, workout_id, reps, sets, weight, trained_day)
VALUES (p_routine_id, p_workout_id, p_reps, p_sets, p_weight, p_trained_day);
END//

CREATE PROCEDURE get_workout_history_by_routine (IN p_routine_id INT)
BEGIN
SELECT workout_history.*
FROM workout_history
WHERE workout_history.routine_id = p_routine_id;
END//

CREATE PROCEDURE delete_history_workout (IN p_history_id INT)
BEGIN
DELETE FROM workout_history
WHERE history_id = p_history_id;
END//

CREATE PROCEDURE delete_workout_history (IN p_routine_id INT)
BEGIN
DELETE FROM workout_history
WHERE routine_id = p_routine_id;
END//

-- Costum workout procedures

CREATE PROCEDURE create_costum_workout (IN p_user_id INT, IN p_workout_name VARCHAR(20), IN p_muscle_group VARCHAR(12))
BEGIN
INSERT INTO workouts (user_id, workout_name, muscle_group)
VALUES (p_user_id, p_workout_name, p_muscle_group);
END//

CREATE PROCEDURE delete_costum_workout (IN p_workout_id INT)
BEGIN
    DELETE FROM workouts
    WHERE workout_id = p_workout_id;
END//