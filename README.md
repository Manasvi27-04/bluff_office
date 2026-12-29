# Bluff Office

A multiplayer bluffing game for office breaks and team events. Everyone plays on their own phone, in the browser.

**Live:** https://bluffoffice-production-c5a45850.up.railway.app

## How to play
1. Open the link and enter your name, a team name (optional) and a room code.
2. Press **Join**, then **Start / Next**.
3. **Answer:** trivia rounds ask for a believable fake answer. Masti rounds ask for a funny one.
4. **Vote:** pick the real answer, or the funniest one. You cannot vote for your own when there are other options.
5. A game has 10 rounds.

## Scoring
- Picking the real answer: +1000 to you.
- Each vote for your answer: +500 to you.

## Small team and tournament
- **Small team:** leave the team name empty. Scores are shown per player.
- **Tournament:** the whole office joins one room with different team names. Each team votes on answers written by another team. A successful vote earns team points of 500 divided by the voting team's size, so bigger teams are not favoured.

## Choices I made
- **Phone browser:** nothing to install.
- **Room codes:** a quick way to join the same game.
- **Trivia plus masti rounds:** some knowledge, some office, college and hostel humour.
- **Timers (90s answer, 60s vote):** one inactive player cannot stall the game.
- **Node.js, Express and Socket.IO:** every phone updates live. Hosted on Railway.

## Known limitations
- A player who disconnects must refresh and rejoin, and their score resets.
- Game data is kept in memory, so a server restart clears all rooms.

## Run locally
```
npm install
npm start
```
Then open http://localhost:3000
