const express = require('express');
const router = express.Router();

const bcrypt = require('bcrypt');
const { pool } = require('../config/database');

router.post('/update_user', async (req, res) => {

    try {
        const { userId, username, email } = req.body;
        const [results] = await pool.query('CALL update_user(?, ?, ?)', [userId, username, email]);
        res.json({ message: 'User updated successfully', user: results[0][0] });
    } catch (error) {
        console.error('Error updating user:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

module.exports = router;