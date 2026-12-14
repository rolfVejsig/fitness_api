const express = require('express');
const router = express.Router();
const { pool } = require('../config/database');

function isDate(value) {
    return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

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
            'SELECT session_id, completed_at FROM workout_sessions WHERE session_id = ? AND user_id = ?',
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
                    && !/^\d+$/.test(String(exercise.workout_id)))) {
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

            for (let index = 0; index < exercise.sets.length; index += 1) {
                const set = exercise.sets[index];
                if (!set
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
                        index + 1,
                        set.reps ?? null,
                        set.kg ?? null
                    ]
                );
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

router.get('/workout_stats/:user_id', async (req, res) => {
    try {
        const [totals] = await pool.query(
            `SELECT COUNT(*) AS workouts,
                    COALESCE(SUM(duration_seconds), 0) AS duration_seconds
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

module.exports = router;
