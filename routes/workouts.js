
const express = require('express');
const router = express.Router();

const { pool } = require('../config/database');

router.get('/workouts/:user_id', async (req, res) => {

    try {
        const { user_id } = req.params;

        const [results] = await pool.query(
            'CALL get_workouts(?)',
            [user_id]
        );

        const workouts = results[0];
        res.json(workouts);

    } catch (error) {
        console.error('Error fetching workouts:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

router.post('/create_user_workout', async (req, res) => {

    try {
        const { routine_id, workout_id, reps, sets, weight } = req.body;
        if (!routine_id || !workout_id) {
            return res.status(400).json({ error: 'A routine ID and workout ID are required.' });
        }

        const [results] = await pool.query(
            'CALL create_user_workout(?, ?, ?, ?, ?)',
            [routine_id, workout_id, reps, sets, weight]
        );

        res.status(201).json({ message: 'User workout created successfully' });

    } catch (error) {
        console.error('Error creating workout:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

router.get('/user_workouts/:routine_id', async (req, res) => {

    try {
        const { routine_id } = req.params;

        const [results] = await pool.query(
            'CALL get_user_workouts_by_routine(?)',
            [routine_id]
        );

        res.json(results[0]);

    } catch (error) {
        console.error('Error fetching user workouts:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

router.delete('/user_workout/:user_workout_id', async (req, res) => {

    try {
        const { user_workout_id } = req.params;

        const [results] = await pool.query(
            'CALL delete_user_workout(?)',
            [user_workout_id]
        );

        res.json({ message: 'User workout deleted successfully' });

    } catch (error) {
        console.error('Error deleting user workout:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

router.post('/add_to_history', async (req, res) => {

    try {
        const { routine_id, workout_id, reps, sets, weight, date } = req.body;

        const [results] = await pool.query(
            'CALL create_history_workout(?, ?, ?, ?, ?, ?)',
            [routine_id, workout_id, reps, sets, weight, date]
        );

        res.status(201).json({ message: 'Workout added to history successfully' });

    } catch (error) {
        console.error('Error adding workout to history:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

router.get('/history/:routine_id', async (req, res) => {

    try {
        const { routine_id } = req.params;

        const [results] = await pool.query(
            'CALL get_workout_history_by_routine(?)',
            [routine_id]
        );

        res.json(results[0]);

    } catch (error) {
        console.error('Error fetching history:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

router.delete('/history/:history_id', async (req, res) => {

    try {
        const { history_id } = req.params;

        const [results] = await pool.query(
            'CALL delete_history_workout(?)',
            [history_id]
        );

        res.json({ message: 'History workout deleted successfully' });

    } catch (error) {
        console.error('Error deleting history workout:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

router.delete('/workout_history/:routine_id', async (req, res) => {

    try {
        const { routine_id } = req.params;

        const [results] = await pool.query(
            'CALL delete_workout_history(?)',
            [routine_id]
        );

        res.json({ message: 'Workout history deleted successfully' });

    } catch (error) {
        console.error('Error deleting workout history:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

module.exports = router;
