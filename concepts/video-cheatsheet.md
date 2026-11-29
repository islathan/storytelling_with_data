# Video cheat sheet: Orbit of History (10 min + 2 min reflection)

## Setup (before recording)
- [ ] Laptop on a **phone hotspot**, `npm run dev`, port allowed (`sudo ufw allow 5173/tcp`)
- [ ] Laptop → big screen/beamer, **sound on** (M), browser fullscreen (F11), notifications off
- [ ] 2–3 phones charged, Do Not Disturb, brightness up, **screen recording on**
- [ ] Laptop screen recording (OBS) at 1080p, room camera on a tripod showing big screen + players
- [ ] Do a dry run once (QR join, one round), then reload the page

**Edit:** big screen recording as the main picture · phone recording as a picture-in-picture in the play part · room camera for intro, reactions, outro.

## Running order

| Time | Part | Show | Say (key points) | Who |
|---|---|---|---|---|
| 0:00 | **Hook** | Room cam → big screen, Story mode autoplays, sound on | "7,500 rocket launches, 67 years, in 60 seconds." Let it play ~20 s | M |
| 0:45 | **Data** | About dialog / quick slide | Kaggle, 5 CSVs, 7,500 launches; joins by name; Node script → one compact JSON; counts recomputed; USSR+Russia merged; quoted figures checked at every build | E |
| 1:45 | **Metaphor** | Story mode, pause on a chapter | Earth seen from orbit, the sky fills up. Position = launch site · shell height = orbit · color = country · red = failure. 4 chapters = the story (Race, Routine, Slump, New Boom) | M |
| 3:00 | **Play together** (live) | Lobby QR → phones join → round 2 "failures" | Scan, draw on phone, lock in. Reveal: globe replays + real line over everyone's guess → leaderboard. Point at the "most people get it wrong" moment | both |
| 6:00 | **Explore** | Explore mode | The 4 required interactions, in this order: ① rotate/zoom, click Baikonur → **detail card** ② **filters**: Failed, Crewed only ③ **heatmap** + zoom out → **clusters** ④ **Trends** chart (hover, click to jump) ⑤ timeline play 4× | E |
| 8:15 | **Design** | Close-ups: type, colors, legend | Principles below, 3–4 of them, briefly | M |
| 9:15 | **Tech + close** | Laptop + phone side by side | Three.js on the GPU (all 7,500 points, rockets in shaders), phone via the dev server's WebSocket, sound synthesized live. Closing line | E |
| 10:00 | **Reflection** | Room cam, both on camera | See below | both |

## Lecture principles to name (pick, don't list all)
- **Information = reducing uncertainty** (Shannon, VL2): the game makes people commit to a guess first, so the reveal *is* the information. *(Prediction first: Kim et al. 2017, NYT "You Draw It")*
- **Data → information → knowledge** (VL3): data + context = information; drawing and comparing = learning by doing (SECI internalisation).
- **Multimedia & modalities** (VL3): time-based media the user controls (timeline, replay); seeing + hearing (sound) + touch/vibration (phone).
- **Audience & goal** (VL4, SIE formula): non-experts, 3 minutes, no prior knowledge; one message per chapter.
- **5–8 facts in short-term memory** (VL5): 4 chapters, 4 rounds, one sentence of insight each.
- **Sequence** (VL5): chronological structure for the story; network structure for Explore (free).
- **Lean-back vs lean-forward** (VL5): Story = watch, Play/Explore = act, phone = personal second screen.
- **Don't make me think / cut words** (Krug, VL5): one action per screen, short labels.
- **Gestalt** (VL5): *similarity* = same color per country everywhere · *common fate* = the real line and the globe replay move in sync · *Prägnanz* = one accent color (orange) only for "what really happened" · *continuity* = drawing continues the given line.
- **Color** (VL5): red = failure/danger, consistent palette for recognition, monochrome globe so only data is colored.
- **Required interactions** (brief): 3D navigation ✓ filters ✓ details on demand ✓ heatmap/clusters ✓.

## Reflection: plan of 07.10 vs result (2 min)
| 07.10 plan | Now | Why |
|---|---|---|
| Globe, sites, time axis | kept | worked from day one |
| Columns of light (height = year) | rockets into orbit shells (height = orbit) | shows *where* things went, not only when |
| Guided 4-chapter story | Story mode + a game | watching alone was passive |
| Tapping game (v2) | dropped → Higher/Lower → **Draw the Space Race** | tapping couldn't keep up; guessing a line teaches the trend |
| WebXR, Blender rockets | dropped | effort vs. value; 3D in the browser was enough |
| — | phone multiplayer, sound, Trends chart, crewed filter | more interaction layers, social |

**One-line lessons:** test with real people early · cut features that don't serve the story · design is part of the message.

## Closing line
"We didn't want people to read 7,500 rows. We wanted them to guess, be wrong, and remember why."
