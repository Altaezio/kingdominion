# TODOs:
- rename week to season and season to career (many fights per season, many seasons per career, usualy one career per fighter)
- have the fighters created for the test-combat being temporary
- put all fighter data that can be modified during combat in the map itself (maybe with the entity system once implemented)

## Later
- find how to have numbers and letters properly shown around the map to give map coords
- cell inspector
- entity system to have more than just fighters on the map
- FX system ? (an overlay map ? special entities ?)
- write down modifiers descriptions in git
- modifier levels
	1. The base level. All the behavior expected for the modifier
	2. Value upgrade. The modifier behaves the same but with better values
	3. Behavior upgrade. A new feature is added to the modifier. It is supposed to be strictly better (in a vacuum)
- add possibility for modifiers to be disableable temporary during a fight (from another modifier) AND for all fights (from player input) (how ? when ? why ?)
- message animation ? (modifying repeatidly the same message ?)
- Have non optimal actions still returned with very low weight (for more randomness and unpredictability ?)
- use Object.hasOwn instead of hasOwnProperty

## Ideas
- map
 - more things on maps
 - premade map
 - generated maps ?
- Suggesteur de Mod
- Level up des mods for the winner of the week
- anyone who won a match can disable a modifier

## Modifier ideas
- effect inFire (how different from poison ?)
- fire breathing (+1 dégât et feu à l'attaque)
- boule de feu
- attack d'opportunité

## Done
- have the test-combat command take parameters for fighter count, random count, maximum, teams, and team count
- add the Kingdominion role to members when they successfully /join
- run an opt-in automated integration season with 4–6 no-delay fights and a random survey daily, archive each seven-day season, and report failures to a configured Discord channel
- run a persistent local combat without Discord output using a test guild's saved data
- go through current tests to find edge cases
- movement commands respect map bounds and do not suggest moves outside the arena
- track who killed who and save the number of kills
- do not ask for moving instruction when you already have any action
- solve the north being down issue by drawing the map from north to south
- automaticaly detect who's interacting and give their fighter first in the list of suggested fighters
- 3 level of details (résumé < important < detail) résumé being saved for the résumé (only death for now ?), important being sent during the combat, but only for big events (hit and death ?), detail being every event
- getFighterInfo's in-combat default value should be if a combat is running or not
- have the runGame parameters of the current map be saved so it can be used by the resume
- do not create a new empty map at the end of a fight
- make it so combat logic fetches fighters only from the arena ones
- have the turn delay to be 30 mins (keep the current action delay)
- start at 9 and not 8
- have the run command telling you that a game is already running
- have the scheduler message being public
- have the join message being public
- have access to current fight data
- have daily combat with a pause in the week-end
- have combat statistics (win / death / kills etc)
- Survey giving new modifiers
- Tags
- Seed (optional `/test-combat seed:` for reproducible test fights)
- Localized mod description
- solve inconsitency betwenn id modifierId and type for mod and events !!
- Mod esquive
- Mod tir à l'arc
- Mod spin attack
- Mod lance
- Mod dash
- Have test-combat with faster turns (timer as an option? / function to go to next action ?? / no wait ???)
- Separate game logic from visualization (engine vs renderer)
- solve fighter-info showing the wrong owner
- create AI skills