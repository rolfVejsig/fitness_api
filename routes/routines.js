const express = require('express');
const router = express.Router();
const { pool } = require('../config/database');

function isValidRoutine(name, exercises) {
    return typeof name === 'string'
        && name.trim().length > 0
        && name.trim().length <= 20
        && Array.isArray(exercises)
        && exercises.length > 0
        && exercises.every((exercise) =>
            exercise
            && typeof exercise.name === 'string'
            && exercise.name.trim().length > 0
            && exercise.name.trim().length <= 20
            && typeof exercise.muscle_group === 'string'
            && exercise.muscle_group.trim().length > 0
            && exercise.muscle_group.trim().length <= 12
            && (exercise.workout_id == null
                || /^\d+$/.test(String(exercise.workout_id)))
            && Array.isArray(exercise.sets)
            && exercise.sets.every((set) =>
                set
                && (set.reps == null || (Number.isInteger(set.reps) && set.reps > 0))
                && (set.kg == null || (Number.isFinite(set.kg) && set.kg >= 0))
            )
        );
}

async function getRoutineExercises(queryable, routineId) {
    const [exercises] = await queryable.query(
        `SELECT user_workouts.user_workout_id, user_workouts.workout_id,
                workouts.workout_name, workouts.muscle_group,
                user_workouts.reps, user_workouts.sets, user_workouts.weight
         FROM user_workouts
         JOIN workouts ON workouts.workout_id = user_workouts.workout_id
         WHERE user_workouts.routine_id = ?
         ORDER BY user_workouts.user_workout_id`,
        [routineId]
    );

    return Promise.all(exercises.map(async (exercise) => {
        const [sets] = await queryable.query(
            'SELECT set_number, reps, weight FROM user_workout_sets WHERE user_workout_id = ? ORDER BY set_number',
            [exercise.user_workout_id]
        );
        const routineSets = sets.length > 0
            ? sets.map((set) => ({
                reps: set.reps == null ? null : Number(set.reps),
                kg: set.weight == null ? null : Number(set.weight)
            }))
            : Array.from({ length: Math.max(Number(exercise.sets) || 0, 0) }, () => ({
                reps: exercise.reps,
                kg: exercise.weight
            }));

        return {
            user_workout_id: exercise.user_workout_id,
            workout_id: exercise.workout_id,
            name: exercise.workout_name,
            muscle_group: exercise.muscle_group,
            sets: routineSets
        };
    }));
}

async function saveExercises(connection, routineId, userId, exercises) {
    for (const exercise of exercises) {
        let workoutId = exercise.workout_id;
        if (workoutId == null) {
            const [workoutResult] = await connection.query(
                'INSERT INTO workouts (user_id, workout_name, muscle_group) VALUES (?, ?, ?)',
                [userId, exercise.name.trim(), exercise.muscle_group.trim()]
            );
            workoutId = workoutResult.insertId;
        } else {
            const [workouts] = await connection.query(
                'SELECT workout_id FROM workouts WHERE workout_id = ? AND (user_id = ? OR user_id IS NULL)',
                [workoutId, userId]
            );
            if (workouts.length === 0) {
                const error = new Error('An exercise does not exist or is unavailable to this user.');
                error.statusCode = 400;
                throw error;
            }
        }

        const sets = exercise.sets;
        const firstSet = sets[0] || {};
        const [userWorkoutResult] = await connection.query(
            'INSERT INTO user_workouts (routine_id, workout_id, reps, sets, weight) VALUES (?, ?, ?, ?, ?)',
            [
                routineId,
                workoutId,
                firstSet.reps ?? null,
                sets.length,
                firstSet.kg == null ? null : Math.round(firstSet.kg)
            ]
        );

        for (let index = 0; index < sets.length; index += 1) {
            await connection.query(
                'INSERT INTO user_workout_sets (user_workout_id, set_number, reps, weight) VALUES (?, ?, ?, ?)',
                [
                    userWorkoutResult.insertId,
                    index + 1,
                    sets[index].reps ?? null,
                    sets[index].kg ?? null
                ]
            );
        }
    }
}

router.get('/routines/:user_id', async (req, res) => {
    try {
        const [resultSets] = await pool.query(
            'CALL get_routines_by_user(?)',
            [req.params.user_id]
        );
        const routines = await Promise.all((resultSets[0] || []).map(async (routine) => ({
            ...routine,
            exercises: await getRoutineExercises(pool, routine.routine_id)
        })));
        res.json(routines);
    } catch (error) {
        console.error('Error fetching routines:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

router.post('/create_routine', async (req, res) => {
    const { routine_name, user_id, exercises } = req.body;
    const userId = Number(user_id);
    if (!Number.isInteger(userId) || userId < 1 || !isValidRoutine(routine_name, exercises)) {
        return res.status(400).json({ error: 'A valid routine name, user ID, and exercises are required.' });
    }

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        const [routineResult] = await connection.query(
            'CALL create_routine(?, ?)',
            [routine_name.trim(), userId]
        );
        const routineId = routineResult[0][0].id;
        await saveExercises(connection, routineId, userId, exercises);
        const savedExercises = await getRoutineExercises(connection, routineId);
        await connection.commit();
        res.status(201).json({
            message: 'Routine created successfully',
            routine: {
                routine_id: routineId,
                routine_name: routine_name.trim(),
                user_id: userId,
                exercises: savedExercises
            }
        });
    } catch (error) {
        await connection.rollback();
        if (error.statusCode) {
            return res.status(error.statusCode).json({ error: error.message });
        }
        console.error('Error creating routine:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    } finally {
        connection.release();
    }
});

router.post('/update_routine', async (req, res) => {
    const { routine_id, routine_name, user_id, exercises } = req.body;
    const userId = Number(user_id);
    if (!routine_id
        || !Number.isInteger(userId)
        || userId < 1
        || !isValidRoutine(routine_name, exercises)) {
        return res.status(400).json({ error: 'A routine ID, user ID, valid name, and exercises are required.' });
    }

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        const [ownedRoutines] = await connection.query(
            'SELECT routine_id FROM routines WHERE routine_id = ? AND user_id = ?',
            [routine_id, userId]
        );
        if (ownedRoutines.length === 0) {
            await connection.rollback();
            return res.status(404).json({ error: 'Routine not found.' });
        }

        await connection.query(
            'CALL update_routine(?, ?)',
            [routine_id, routine_name.trim()]
        );
        await connection.query(
            'DELETE FROM user_workouts WHERE routine_id = ?',
            [routine_id]
        );
        await saveExercises(connection, routine_id, userId, exercises);
        const savedExercises = await getRoutineExercises(connection, routine_id);
        await connection.commit();
        res.json({
            message: 'Routine updated successfully',
            routine: {
                routine_id,
                routine_name: routine_name.trim(),
                user_id: userId,
                exercises: savedExercises
            }
        });
    } catch (error) {
        await connection.rollback();
        if (error.statusCode) {
            return res.status(error.statusCode).json({ error: error.message });
        }
        console.error('Error updating routine:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    } finally {
        connection.release();
    }
});

router.delete('/delete_routine/:routine_id', async (req, res) => {
    const userId = Number(req.query.user_id);
    if (!Number.isInteger(userId) || userId < 1) {
        return res.status(400).json({ error: 'A user ID is required.' });
    }

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        const [ownedRoutines] = await connection.query(
            'SELECT routine_id FROM routines WHERE routine_id = ? AND user_id = ?',
            [req.params.routine_id, userId]
        );
        if (ownedRoutines.length === 0) {
            await connection.rollback();
            return res.status(404).json({ error: 'Routine not found.' });
        }
        await connection.query(
            'DELETE FROM user_workouts WHERE routine_id = ?',
            [req.params.routine_id]
        );
        await connection.query(
            'UPDATE workout_history SET routine_id = NULL WHERE routine_id = ?',
            [req.params.routine_id]
        );
        await connection.query(
            'CALL delete_routine(?)',
            [req.params.routine_id]
        );
        await connection.commit();
        res.json({ message: 'Routine deleted successfully' });
    } catch (error) {
        await connection.rollback();
        console.error('Error deleting routine:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    } finally {
        connection.release();
    }
});

module.exports = router;
