
const express = require('express');
const router = express.Router();

const bcrypt = require('bcrypt');
const { pool } = require('../config/database');

router.get('/workouts', async (req, res) => {

    try {
        const [results] = await pool.query('CALL get_workouts()');
        const workouts = results[0];
        res.json(workouts);
    } catch (error) {
        console.error('Error fetching workouts:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

router.post('/create_user_workout', async (req, res) => {

    try {
        const { user_id, workout_id, reps, sets, weight } = req.body;
        const [results] = await pool.query('CALL create_user_workout(?, ?, ?, ?, ?)', [user_id, workout_id, reps, sets, weight]);
        res.status(201).json({ message: 'User workout created successfully' });
    } catch (error) {
        console.error('Error creating workout:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

router.get('/user_workouts/:routine_id', async (req, res) => {

    try {
        const { routine_id } = req.params;
        const [results] = await pool.query('CALL get_user_workouts_by_routine(?)', [routine_id]);
        res.json(results[0]);
    } catch (error) {
        console.error('Error fetching user workouts:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

router.delete('/user_workout/:user_workout_id', async (req, res) => {

    try {
        const { user_workout_id } = req.params;
        const [results] = await pool.query('CALL delete_user_workout(?)', [user_workout_id]);
        res.json({ message: 'User workout deleted successfully' });
    } catch (error) {
        console.error('Error deleting user workout:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

module.exports = router;