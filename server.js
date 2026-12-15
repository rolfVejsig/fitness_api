const express = require('express');

const app = express();
const PORT = 3000;
const loginRoutes = require('./routes/login');
const signUpRoutes = require('./routes/sign_up');
const userRoutes = require('./routes/users');
const routinesRoutes = require('./routes/routines');
const workoutsRoutes = require('./routes/workouts');
const activityRoutes = require('./routes/activity');

app.use(express.json());

// routes
app.use('/api', loginRoutes);
app.use('/api', signUpRoutes);
app.use('/api', userRoutes);
app.use('/api', routinesRoutes);
app.use('/api', workoutsRoutes);
app.use('/api', activityRoutes);

app.get('/', (req, res) => {
    res.json({message: 'fitness API is running'});
});

// start server
app.listen(PORT, '0.0.0.0', () => {console.log(`server running on port ${PORT}`);});