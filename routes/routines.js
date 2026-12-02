const express = require('express');
const router = express.Router();

const bcrypt = require('bcrypt');
const { pool } = require('../config/database');

router.get('/routines/:user_id', async (req, res) => {

    try {
        const { user_id } = req.params;
        const [routines] = await pool.query('CALL get_routines_by_user(?)', [user_id]);
        res.json(routines);
    } catch (error) {
        console.error('Error fetching routines:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

router.post('/create_routine', async (req, res) => {

    try {
        const { routine_name, user_id } = req.body;
        const [results] = await pool.query('CALL create_routine(?, ?)', [routine_name, user_id]);
        res.status(201).json({ message: 'Routine created successfully', routine: results[0][0] });
    } catch (error) {
        console.error('Error creating routine:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

router.post('/update_routine', async (req, res) => {

    try {
        const { routine_id, routine_name } = req.body;
        const [results] = await pool.query('CALL update_routine(?, ?)', [routine_id, routine_name]);
        res.json({ message: 'Routine updated successfully', routine: results[0][0] });
    } catch (error) {
        console.error('Error updating routine:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

router.delete('/delete_routine/:routine_id', async (req, res) => {

    try {
        const { routine_id } = req.params;
        const [results] = await pool.query('CALL delete_routine(?)', [routine_id]);
        res.json({ message: 'Routine deleted successfully' });
    } catch (error) {
        console.error('Error deleting routine:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

module.exports = router;