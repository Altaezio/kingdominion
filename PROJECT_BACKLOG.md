# TODOs:
-[x] have access to current fight data
-[x] have daily combat with a pause in the week-end
-[x] have combat statistics (win / death / kills etc)
-[x] Survey giving new modifiers
-[x] Tags
-[x] Seed (optional `/test-combat seed:` for reproducible test fights)
-[x] Localized mod description
-[x] solve inconsitency betwenn id modifierId and type for mod and events !!
-[x] Mod esquive
-[x] Mod tir à l'arc
-[x] Mod spin attack
-[x] Mod lance
-[x] Mod dash
-[x] Have test-combat with faster turns (timer as an option? / function to go to next action ?? / no wait ???)
-[x] Separate game logic from visualization (engine vs renderer)
-[x] solve fighter-info showing the wrong owner
-[x] create AI skills
-[] have the join message being public
-[] have the scheduler message being public (or I forget that I scheduled lol)
-[] have the run command telling you that a game is already running
-[] start at 9 and not 8 and have the turn delay to be 30 mins (keep the current action delay)
-[] make it so combat logic fetches fighters only from the arena ones
-[] have a better restart/resume => do not create a new empty map at the end of a fight and have the runGame parameters of the current map be saved so it can be used by the restart and resume
-[] getFighterInfo's in-combat default value should be if a combat is running or not
-[] 3 level of details (résumé < important < detail) résumé being saved for the résumé (only death for now ?), important being sent during the combat, but only for big events (hit and death ?), detail being every event
-[] automaticaly detect who's interacting and give their fighter first in the list of suggested fighters
-[] solve the north being down issue (just swap north and south names ? or swap order of drawing)
-[] have a system to run locally a fight without Discord to test basic commands and stuff (integration testing) (paving for continuous testing fight to catch bugs and wrong behaviour)

## Later
-[] Mod en feu
-[] Mod fire breathing (+1 dégât et feu à l'attaque)
-[] Mod boule de feu
-[] unit tests for Mods
-[] Mod attack d'opportunité
-[] Have non optimal actions still returned with very low weight (for more randomness and unpredictability ?)

## Ideas
- map
 - more things on maps
 - premade map
 - generated maps ?
- Suggesteur de Mod
- Level up des mods
