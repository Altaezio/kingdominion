# TODOs:
- 3 level of details (résumé < important < detail) résumé being saved for the résumé (only death for now ?), important being sent during the combat, but only for big events (hit and death ?), detail being every event
- automaticaly detect who's interacting and give their fighter first in the list of suggested fighters
- solve the north being down issue (just swap north and south names ? or swap order of drawing)
- have a system to run locally a fight without Discord to test basic commands and stuff (integration testing) (paving for continuous testing fight to catch bugs and wrong behaviour)
- go through current tests to find edge cases
- do not ask for moving instruction when you already have any action
- track who killed who and save the number of kills
- add the kindominier role to everyone who /join

## Later
- Have non optimal actions still returned with very low weight (for more randomness and unpredictability ?)

## Ideas
- map
 - more things on maps
 - premade map
 - generated maps ?
- Suggesteur de Mod
- Level up des mods

## Modifier ideas
- effect inFire (how different from poison ?)
- fire breathing (+1 dégât et feu à l'attaque)
- boule de feu
- attack d'opportunité

## Done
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