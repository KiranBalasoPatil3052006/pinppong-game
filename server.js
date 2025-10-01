// server.js

// 1. Dependencies
// Loads environment variables from a .env file into process.env
require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors'); // Essential for Netlify frontend communication

const app = express();
// Use the port defined in .env or default to 3000
const PORT = process.env.PORT || 3000;
const MONGODB_URI = process.env.MONGODB_URI; // Your Atlas connection string

// 2. Middleware
// Allow requests from any origin (your Netlify site)
app.use(cors());
// Parse incoming JSON payloads
app.use(express.json());

// 3. MongoDB Connection
if (!MONGODB_URI) {
    console.error("FATAL ERROR: MONGODB_URI is not defined in .env file.");
    process.exit(1);
}

mongoose.connect(MONGODB_URI, {
    // These options are now deprecated in modern Mongoose, but good for compatibility check
    // useNewUrlParser: true, 
    // useUnifiedTopology: true,
    serverSelectionTimeoutMS: 5000, // Timeout after 5s
})
.then(() => console.log('✅ MongoDB connection successful.'))
.catch(err => console.error('❌ MongoDB connection error:', err));


// 4. Mongoose Schema and Model
const scoreSchema = new mongoose.Schema({
    // Player name, trimmed and limited to 10 characters
    name: { 
        type: String, 
        required: true, 
        trim: true, 
        maxlength: 10,
        // Enforce capitalization for consistent grouping
        set: (v) => v.charAt(0).toUpperCase() + v.slice(1).toLowerCase() 
    },
    // The score achieved in the rally
    score: { 
        type: Number, 
        required: true, 
        min: 0,
        index: true // Index for quick sorting
    },
    // Timestamp of when the score was recorded
    timestamp: { 
        type: Date, 
        default: Date.now 
    },
});

const Score = mongoose.model('Score', scoreSchema);


// 5. API Routes

// POST /api/scores - Save a new score submitted by a player
app.post('/api/scores', async (req, res) => {
    try {
        const { name, score } = req.body;
        
        // Basic Input Validation
        if (!name || typeof score !== 'number' || score < 0 || name.trim().length === 0) {
            return res.status(400).json({ message: 'Invalid player name or score.' });
        }

        // 5a. Save the new score record
        const newScore = new Score({ name, score });
        await newScore.save();

        res.status(201).json({
            message: 'Score saved successfully.',
            score: newScore.score
        });

    } catch (error) {
        console.error('Error saving score:', error);
        res.status(500).json({ message: 'Internal server error while saving score.' });
    }
});

// GET /api/leaderboard - Get the top 10 unique player high scores
app.get('/api/leaderboard', async (req, res) => {
    try {
        // Use MongoDB Aggregation Pipeline to calculate the leaderboard efficiently
        const leaderboard = await Score.aggregate([
            {
                // Group all scores by player name. Find the highest (max) score for each player.
                $group: {
                    _id: "$name", // Grouping key is the player's name
                    maxScore: { $max: "$score" } // The highest score for that name
                }
            },
            {
                // Reformat the output documents
                $project: {
                    _id: 0, // Exclude the default MongoDB _id
                    name: "$_id", // Rename the group key to 'name'
                    score: "$maxScore" // Rename the max score to 'score'
                }
            },
            {
                // Sort the results: highest score first, then alphabetically by name
                $sort: { score: -1, name: 1 } // -1 for descending (highest score first)
            },
            {
                // Limit the results to the top 10 players
                $limit: 10
            }
        ]);

        res.status(200).json(leaderboard);

    } catch (error) {
        console.error('Error fetching leaderboard:', error);
        res.status(500).json({ message: 'Internal server error while fetching leaderboard.' });
    }
});

// Basic root route for Render health check
app.get('/', (req, res) => {
    res.send('RPSIT Rally API is running! 🚀');
});


// 6. Server Start
app.listen(PORT, () => {
    console.log(`Server listening on http://localhost:${PORT}`);
});