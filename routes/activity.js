const express = require('express');
const router = express.Router();
const { pool } = require('../config/database');

function isDate(value) {
    return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function isUserId(value) {
    return /^\d+$/.test(String(value)) && Number(value) > 0;
}

router.get('/goals/:user_id', async (req, res) => {
    const { user_id: userId } = req.params;
    if (!isUserId(userId)) {
        return res.status(400).json({ error: 'A valid user ID is required.' });
    }

    try {
        const [rows] = await pool.query(
            'SELECT weekly_workout_goal, daily_step_goal FROM user_goals WHERE user_id = ?',
            [userId]
        );
        res.json(rows[0] || {
            weekly_workout_goal: null,
            daily_step_goal: null
        });
    } catch (error) {
        console.error('Error fetching user goals:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

router.put('/goals', async (req, res) => {
    const {
        user_id: userId,
        weekly_workout_goal: weeklyGoal,
        daily_step_goal: dailyGoal
    } = req.body;
    const hasWeeklyGoal = Object.prototype.hasOwnProperty.call(req.body, 'weekly_workout_goal');
    const hasDailyGoal = Object.prototype.hasOwnProperty.call(req.body, 'daily_step_goal');
    const validWeeklyGoal = weeklyGoal == null
        || (Number.isInteger(weeklyGoal) && weeklyGoal >= 1 && weeklyGoal <= 21);
    const validDailyGoal = dailyGoal == null
        || (Number.isInteger(dailyGoal) && dailyGoal >= 1 && dailyGoal <= 100000);
    if (!isUserId(userId)
        || (!hasWeeklyGoal && !hasDailyGoal)
        || (!weeklyGoal && !dailyGoal)
        || !validWeeklyGoal
        || !validDailyGoal) {
        return res.status(400).json({ error: 'Valid user goals are required.' });
    }

    try {
        await pool.query(
            `INSERT INTO user_goals (user_id, weekly_workout_goal, daily_step_goal)
             VALUES (?, ?, ?)
             ON DUPLICATE KEY UPDATE
                 weekly_workout_goal = COALESCE(VALUES(weekly_workout_goal), weekly_workout_goal),
                 daily_step_goal = COALESCE(VALUES(daily_step_goal), daily_step_goal)`,
            [userId, weeklyGoal ?? null, dailyGoal ?? null]
        );
        const [rows] = await pool.query(
            'SELECT weekly_workout_goal, daily_step_goal FROM user_goals WHERE user_id = ?',
            [userId]
        );
        res.json(rows[0]);
    } catch (error) {
        console.error('Error saving user goals:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

router.get('/steps/:user_id', async (req, res) => {
    const date = req.query.date || new Date().toISOString().slice(0, 10);
    if (!isDate(date)) {
        return res.status(400).json({ error: 'Date must use YYYY-MM-DD format.' });
    }

    try {
        const [rows] = await pool.query(
            'SELECT steps FROM daily_steps WHERE user_id = ? AND step_date = ?',
            [req.params.user_id, date]
        );
        res.json({ date, steps: rows.length ? rows[0].steps : 0 });
    } catch (error) {
        console.error('Error fetching daily steps:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

router.put('/steps', async (req, res) => {
    const { user_id, step_date, steps } = req.body;
    if (!user_id || !isDate(step_date) || !Number.isInteger(steps) || steps < 0) {
        return res.status(400).json({ error: 'A user ID, date, and non-negative step count are required.' });
    }

    try {
        await pool.query(
            `INSERT INTO daily_steps (user_id, step_date, steps)
             VALUES (?, ?, ?)
             ON DUPLICATE KEY UPDATE steps = GREATEST(steps, VALUES(steps))`,
            [user_id, step_date, steps]
        );
        res.json({ date: step_date, steps });
    } catch (error) {
        console.error('Error saving daily steps:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

router.post('/workout_sessions', async (req, res) => {
    const { user_id, routine_id } = req.body;
    if (!user_id || !routine_id) {
        return res.status(400).json({ error: 'A user ID and routine ID are required.' });
    }

    try {
        const [routines] = await pool.query(
            'SELECT routine_name FROM routines WHERE routine_id = ? AND user_id = ?',
            [routine_id, user_id]
        );
        if (routines.length === 0) {
            return res.status(404).json({ error: 'Routine not found.' });
        }

        const [result] = await pool.query(
            'INSERT INTO workout_sessions (user_id, routine_id, routine_name) VALUES (?, ?, ?)',
            [user_id, routine_id, routines[0].routine_name]
        );
        res.status(201).json({
            session_id: result.insertId,
            routine_name: routines[0].routine_name
        });
    } catch (error) {
        console.error('Error starting workout session:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

router.post('/workout_sessions/:session_id/finish', async (req, res) => {
    const { user_id, completed_exercises: completedExercises } = req.body;
    if (!user_id || !Array.isArray(completedExercises)) {
        return res.status(400).json({ error: 'A user ID and completed exercises are required.' });
    }

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        const [sessions] = await connection.query(
            'SELECT session_id, routine_id, completed_at FROM workout_sessions WHERE session_id = ? AND user_id = ?',
            [req.params.session_id, user_id]
        );
        if (sessions.length === 0) {
            await connection.rollback();
            return res.status(404).json({ error: 'Workout session not found.' });
        }
        if (sessions[0].completed_at) {
            await connection.rollback();
            return res.status(409).json({ error: 'Workout session is already complete.' });
        }

        for (const exercise of completedExercises) {
            if (!exercise
                || typeof exercise.name !== 'string'
                || exercise.name.trim().length === 0
                || exercise.name.length > 20
                || typeof exercise.muscle_group !== 'string'
                || exercise.muscle_group.trim().length === 0
                || exercise.muscle_group.length > 12
                || !Array.isArray(exercise.sets)
                || (exercise.workout_id != null
                    && !/^\d+$/.test(String(exercise.workout_id)))
                || (exercise.user_workout_id != null
                    && !/^\d+$/.test(String(exercise.user_workout_id)))) {
                await connection.rollback();
                return res.status(400).json({ error: 'A completed exercise is invalid.' });
            }

            if (exercise.workout_id != null) {
                const [workouts] = await connection.query(
                    'SELECT workout_id FROM workouts WHERE workout_id = ? AND (user_id = ? OR user_id IS NULL)',
                    [exercise.workout_id, user_id]
                );
                if (workouts.length === 0) {
                    await connection.rollback();
                    return res.status(400).json({ error: 'A completed exercise is unavailable to this user.' });
                }
            }

            if (exercise.user_workout_id != null && sessions[0].routine_id != null) {
                const [routineExercises] = await connection.query(
                    'SELECT user_workout_id FROM user_workouts WHERE user_workout_id = ? AND routine_id = ?',
                    [exercise.user_workout_id, sessions[0].routine_id]
                );
                if (routineExercises.length === 0) {
                    await connection.rollback();
                    return res.status(400).json({ error: 'A completed exercise is not part of this routine.' });
                }
            }

            for (let index = 0; index < exercise.sets.length; index += 1) {
                const set = exercise.sets[index];
                const setNumber = set?.set_number ?? index + 1;
                if (!set
                    || typeof set !== 'object'
                    || Array.isArray(set)
                    || !Number.isInteger(setNumber)
                    || setNumber < 1
                    || (set.reps != null && (!Number.isInteger(set.reps) || set.reps < 1))
                    || (set.kg != null && (!Number.isFinite(set.kg) || set.kg < 0))) {
                    await connection.rollback();
                    return res.status(400).json({ error: 'A completed exercise set is invalid.' });
                }
                await connection.query(
                    `INSERT INTO workout_session_sets
                     (session_id, workout_id, exercise_name, muscle_group, set_number, reps, weight)
                     VALUES (?, ?, ?, ?, ?, ?, ?)`,
                    [
                        req.params.session_id,
                        exercise.workout_id ?? null,
                        exercise.name.trim(),
                        exercise.muscle_group.trim(),
                        setNumber,
                        set.reps ?? null,
                        set.kg ?? null
                    ]
                );
                if (exercise.user_workout_id != null && sessions[0].routine_id != null) {
                    await connection.query(
                        `INSERT INTO user_workout_sets
                         (user_workout_id, set_number, reps, weight)
                         VALUES (?, ?, ?, ?)
                         ON DUPLICATE KEY UPDATE reps = VALUES(reps), weight = VALUES(weight)`,
                        [
                            exercise.user_workout_id,
                            setNumber,
                            set.reps ?? null,
                            set.kg ?? null
                        ]
                    );
                }
            }
        }

        const [result] = await connection.query(
            `UPDATE workout_sessions
             SET completed_at = CURRENT_TIMESTAMP,
                 duration_seconds = TIMESTAMPDIFF(SECOND, started_at, CURRENT_TIMESTAMP)
             WHERE session_id = ? AND user_id = ? AND completed_at IS NULL`,
            [req.params.session_id, user_id]
        );
        if (result.affectedRows !== 1) {
            await connection.rollback();
            return res.status(409).json({ error: 'Workout session could not be completed.' });
        }

        await connection.commit();
        const [completed] = await pool.query(
            'SELECT session_id, routine_name, started_at, completed_at, duration_seconds FROM workout_sessions WHERE session_id = ?',
            [req.params.session_id]
        );
        res.json(completed[0]);
    } catch (error) {
        await connection.rollback();
        console.error('Error completing workout session:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    } finally {
        connection.release();
    }
});

router.delete('/workout_sessions/:session_id', async (req, res) => {
    const { session_id: sessionId } = req.params;
    const { user_id: userId } = req.query;
    if (!isUserId(sessionId) || !isUserId(userId)) {
        return res.status(400).json({ error: 'A valid session ID and user ID are required.' });
    }

    try {
        const [result] = await pool.query(
            'DELETE FROM workout_sessions WHERE session_id = ? AND user_id = ? AND completed_at IS NULL',
            [sessionId, userId]
        );
        if (result.affectedRows === 1) {
            return res.json({ message: 'Workout session cancelled.' });
        }

        const [sessions] = await pool.query(
            'SELECT completed_at FROM workout_sessions WHERE session_id = ? AND user_id = ?',
            [sessionId, userId]
        );
        if (sessions.length === 0) {
            return res.status(404).json({ error: 'Workout session not found.' });
        }
        return res.status(409).json({ error: 'A completed workout cannot be cancelled.' });
    } catch (error) {
        console.error('Error cancelling workout session:', error);
        return res.status(500).json({ error: 'Internal Server Error' });
    }
});

router.get('/workout_stats/:user_id', async (req, res) => {
    try {
        const [totals] = await pool.query(
            `SELECT COUNT(*) AS workouts,
                    COALESCE(SUM(duration_seconds), 0) AS duration_seconds,
                    COALESCE(SUM(
                        completed_at >= DATE_SUB(
                            CURDATE(),
                            INTERVAL WEEKDAY(CURDATE()) DAY
                        )
                    ), 0) AS workouts_this_week
             FROM workout_sessions
             WHERE user_id = ? AND completed_at IS NOT NULL`,
            [req.params.user_id]
        );
        const [recent] = await pool.query(
            `SELECT sessions.session_id, sessions.routine_name,
                    sessions.completed_at, sessions.duration_seconds,
                    (SELECT COUNT(*) FROM workout_session_sets
                     WHERE session_id = sessions.session_id) AS sets_completed,
                    (SELECT COALESCE(SUM(reps * weight), 0)
                     FROM workout_session_sets
                     WHERE session_id = sessions.session_id) AS volume_kg
             FROM workout_sessions AS sessions
             WHERE sessions.user_id = ? AND sessions.completed_at IS NOT NULL
             ORDER BY sessions.completed_at DESC
             LIMIT 10`,
            [req.params.user_id]
        );

        res.json({
            workouts: Number(totals[0].workouts),
            minutes: Math.floor(Number(totals[0].duration_seconds) / 60),
            workouts_this_week: Number(totals[0].workouts_this_week),
            recent: recent.map((session) => ({
                ...session,
                sets_completed: Number(session.sets_completed),
                volume_kg: Number(session.volume_kg)
            }))
        });
    } catch (error) {
        console.error('Error fetching workout statistics:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

router.get('/progression/:user_id', async (req, res) => {
    try {
        const [routineRows] = await pool.query(
            `SELECT routines.routine_id, routines.routine_name,
                    user_workouts.workout_id, workouts.workout_name
             FROM routines
             LEFT JOIN user_workouts
               ON user_workouts.routine_id = routines.routine_id
             LEFT JOIN workouts
               ON workouts.workout_id = user_workouts.workout_id
             WHERE routines.user_id = ?
             ORDER BY routines.routine_id, user_workouts.user_workout_id`,
            [req.params.user_id]
        );
        const routines = new Map();
        for (const row of routineRows) {
            const routineId = String(row.routine_id);
            if (!routines.has(routineId)) {
                routines.set(routineId, {
                    id: routineId,
                    name: row.routine_name,
                    exercises: new Map()
                });
            }
            if (row.workout_id != null) {
                const routine = routines.get(routineId);
                const exerciseId = String(row.workout_id);
                if (!routine.exercises.has(exerciseId)) {
                    routine.exercises.set(exerciseId, {
                        id: exerciseId,
                        name: row.workout_name || 'Exercise',
                        points: []
                    });
                }
            }
        }

        const [rows] = await pool.query(
            `SELECT sessions.routine_id, sessions.routine_name,
                    sets.workout_id, sets.exercise_name, sessions.session_id,
                    sessions.completed_at, MAX(sets.weight) AS weight_kg,
                    MAX(sets.reps) AS reps
             FROM workout_session_sets AS sets
             JOIN workout_sessions AS sessions
               ON sessions.session_id = sets.session_id
             WHERE sessions.user_id = ?
               AND sessions.completed_at IS NOT NULL
               AND (sets.weight IS NOT NULL OR sets.reps IS NOT NULL)
             GROUP BY sessions.routine_id, sessions.routine_name,
                      sets.workout_id, sets.exercise_name,
                      sessions.session_id, sessions.completed_at
             ORDER BY sessions.completed_at, sessions.session_id`,
            [req.params.user_id]
        );
        for (const row of rows) {
            const routineId = row.routine_id == null
                ? `archived:${row.routine_name}`
                : String(row.routine_id);
            if (!routines.has(routineId)) {
                routines.set(routineId, {
                    id: routineId,
                    name: row.routine_name,
                    exercises: new Map()
                });
            }
            const routine = routines.get(routineId);
            const exerciseId = row.workout_id == null
                ? `name:${row.exercise_name}`
                : String(row.workout_id);
            if (!routine.exercises.has(exerciseId)) {
                routine.exercises.set(exerciseId, {
                    id: exerciseId,
                    name: row.exercise_name,
                    points: []
                });
            }
            routine.exercises.get(exerciseId).points.push({
                session_id: String(row.session_id),
                completed_at: row.completed_at,
                weight_kg: row.weight_kg == null ? null : Number(row.weight_kg),
                reps: row.reps == null ? null : Number(row.reps)
            });
        }
        res.json(Array.from(routines.values()).map((routine) => ({
            ...routine,
            exercises: Array.from(routine.exercises.values())
        })));
    } catch (error) {
        console.error('Error fetching exercise progression:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

module.exports = router;
