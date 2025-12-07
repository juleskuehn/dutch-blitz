# Dutch Blitz Typing

A web-based typing game inspired by Dutch Blitz, where you race against AI opponents to empty your Blitz pile using keyboard controls.

## Features

- **Typing-based card flipping**: Type 3-letter words to flip cards from your hand to the wood pile
- **Keyboard-only controls**: All actions are performed via keyboard for a seamless typing experience
- **3 AI opponents**: Race against computer-controlled players with configurable difficulty
- **Real-time gameplay**: No turns - everyone plays simultaneously
- **Score tracking**: Track points across multiple rounds

## Game Rules

### Objective
Be the first player to empty your **Blitz pile** (10 cards). When you do, yell "Blitz!" and the round ends.

### Card Types
- **Boy cards**: Red and Blue
- **Girl cards**: Yellow and Green
- Each color has cards numbered 1-10

### Piles
- **Blitz pile**: Your main pile of 10 cards. Empty this to win!
- **Post piles**: 3 piles where you can build descending, alternating gender sequences
- **Wood pile**: Where flipped cards from your hand go
- **Hand**: Your remaining cards (flip 3 at a time by typing)
- **Dutch piles**: Shared center piles, built ascending by same color (1-10)

### Controls

| Key | Action |
|-----|--------|
| Type word | Flip 3 cards from hand to wood pile |
| `0` | Select wood pile top card |
| `1` | Select blitz pile top card |
| `2`, `3`, `4` | Select post pile / Play to post pile |
| `a`-`z` | Play selected card to Dutch pile |
| `ESC` | Cancel current selection |

### Playing Cards

1. **To Dutch piles**: Select a card (0-4), then press a letter key. Cards must be placed in ascending order (1-10) and same color. New piles are auto-assigned letters.

2. **To Post piles**: Select a card (0-4), then press 2-4 to play to that post pile. Cards must be descending and alternate between boy/girl cards.

### Scoring
- **-2 points** for each card remaining in your Blitz pile
- **+1 point** for each card you played to Dutch piles
- First to 75 points wins the game

## Tech Stack

- **Frontend**: Next.js 16+ with React and TypeScript
- **Styling**: Tailwind CSS
- **State Management**: Zustand
- **Database**: MongoDB (ready for Phase 2 multiplayer)
- **Audio**: Web Audio API for sound effects

## Getting Started

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Open http://localhost:3000
```

## Project Structure

```
src/
├── app/                 # Next.js app router
├── components/          # React components
│   ├── Card.tsx         # Card display component
│   ├── PlayerArea.tsx   # Player's card area
│   ├── DutchPilesArea.tsx # Center Dutch piles
│   ├── TypingArea.tsx   # Word typing interface
│   ├── GameBoard.tsx    # Main game layout
│   ├── RoundEndScreen.tsx # Score display
│   └── StartScreen.tsx  # Game intro screen
├── lib/                 # Game logic and utilities
│   ├── gameLogic.ts     # Core game rules
│   ├── gameStore.ts     # Zustand state store
│   ├── words.ts         # Word list for typing
│   ├── sounds.ts        # Sound effect manager
│   ├── utils.ts         # Helper functions
│   └── mongodb.ts       # Database connection
└── types/               # TypeScript definitions
    └── game.ts          # Game type definitions
```

## Phase 2 Roadmap

- [ ] User authentication
- [ ] Online multiplayer with WebSocket
- [ ] Leaderboards
- [ ] Custom game rooms
- [ ] Difficulty settings
- [ ] Longer word options

## License

MIT
